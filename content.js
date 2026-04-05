(() => {
  if (window.__t5008BulkDeleterLoaded__) {
    return;
  }
  window.__t5008BulkDeleterLoaded__ = true;

  function sendLog(message) {
    try {
      chrome.runtime.sendMessage({ type: "LOG", message });
    } catch (_) { }
    console.log("[T5008]", message);
  }

  function isInterviewPage() {
    return location.hostname.endsWith(".turbotaxonline.intuit.com") &&
      location.pathname.startsWith("/secure/interview");
  }

  function normalizeText(el) {
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.visibility !== "hidden" &&
      style.display !== "none" &&
      rect.width > 0 &&
      rect.height > 0;
  }

  function getDeleteLinks() {
    const anchors = Array.from(document.querySelectorAll("a"));
    return anchors.filter((a) => {
      if (!isVisible(a)) return false;

      const text = normalizeText(a).toLowerCase();
      const href = a.getAttribute("href") || "";
      const onclick = a.getAttribute("onclick") || "";

      const looksLikeDeleteText = text === "delete";
      const looksLikeFlowManager =
        href.includes("document.FlowManager.continue(") ||
        onclick.includes("document.FlowManager.continue(");

      return looksLikeDeleteText && looksLikeFlowManager;
    });
  }

  function getYesButton() {
    const exact = document.querySelector('a[data-type="btn_yes"][href*="document.FlowManager.continue"]');
    if (exact && isVisible(exact)) return exact;

    const candidates = Array.from(document.querySelectorAll("a, button, [role='button']"));
    const strictMatch = candidates.find((el) => {
      if (!isVisible(el)) return false;
      const text = normalizeText(el).toLowerCase();
      if (text !== "yes") return false;

      const href = el.getAttribute("href") || "";
      const onclick = el.getAttribute("onclick") || "";
      const dataType = el.getAttribute("data-type") || "";

      return (
        href.includes("document.FlowManager.continue") ||
        onclick.includes("document.FlowManager.continue") ||
        dataType === "btn_yes" ||
        el.closest('.modal') != null
      );
    });

    if (strictMatch) return strictMatch;

    return candidates.find(el => isVisible(el) && normalizeText(el).toLowerCase() === 'yes') || null;
  }

  function getRowLabelFromDeleteLink(link) {
    try {
      const row = link.closest("tr") || link.closest('[role="row"]') || link.parentElement;
      if (!row) return link.id || "unknown-row";
      let text = normalizeText(row).replace(/\s+/g, " ");
      text = text.replace(/Edit \/? Delete/ig, "").trim();
      return text.slice(0, 180) || link.id || "unknown-row";
    } catch {
      return link.id || "unknown-row";
    }
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function waitFor(fn, options = {}) {
    const timeoutMs = options.timeoutMs ?? 15000;
    const intervalMs = options.intervalMs ?? 250;
    const start = Date.now();

    while (Date.now() - start < timeoutMs) {
      const value = fn();
      if (value) return value;
      await delay(intervalMs);
    }
    throw new Error(options.timeoutMessage || "Timed out waiting for condition");
  }

  async function waitForListPage() {
    return waitFor(() => {
      const yes = getYesButton();
      // Simply wait until the Yes confirmation modal is completely destroyed
      // We will wait for the delete links to repopulate in the main loop
      return !yes ? true : null;
    }, {
      timeoutMs: 20000,
      intervalMs: 1000,
      timeoutMessage: "Timed out waiting for Yes confirmation to disappear"
    });
  }

  async function waitForConfirmation() {
    return waitFor(() => getYesButton(), {
      timeoutMs: 15000,
      intervalMs: 250,
      timeoutMessage: "Timed out waiting for Yes confirmation button"
    });
  }

  function userClick(el) {
    try {
      el.scrollIntoView({ behavior: "auto", block: "center" });
    } catch (_) {}

    // Ensure element has an ID so main world can find it
    if (!el.id) {
      el.id = 't5008-temp-id-' + Math.random().toString(36).substring(2, 10);
    }

    try {
      chrome.runtime.sendMessage({
        type: "CLICK_IN_MAIN",
        elementId: el.id
      });
    } catch (e) {
      sendLog("Error delegating MAIN world click: " + e.message);
    }
  }

  async function dryRun() {
    const links = getDeleteLinks();
    if (links.length === 0) {
      sendLog(`Dry run: found ${links.length} deletable row(s); nothing would be deleted.`);
      return;
    }

    const toDelete = links;
    sendLog(`Dry run: detected ${links.length} delete link(s).`);
    sendLog(`Dry run: would delete ${toDelete.length} slip(s).`);

    toDelete.forEach((link, index) => {
      const label = getRowLabelFromDeleteLink(link);
      sendLog(`Dry run ${index + 1}/${toDelete.length}: would click Delete for "${label}"`);
    });
  }

  async function startDelete() {
    let failureCount = 0;
    let deletedCount = 0;
    
    // Take an initial tally
    const initialLinks = getDeleteLinks();
    const totalCount = initialLinks.length;

    sendLog(`Starting deletion: detected ${totalCount} delete link(s).`);

    while (true) {
      let links = getDeleteLinks();

      // If the page is currently loading or reloading, links will temporarily be 0.
      // We MUST keep checking every 1s until they appear. We afford a generous 180-second loading tolerance
      // because recalculating tax returns with hundreds of slips takes a long time.
      if (links.length === 0) {
        try {
          links = await waitFor(() => {
            const l = getDeleteLinks();
            return l.length > 0 ? l : null;
          }, { timeoutMs: 180000, intervalMs: 1000, timeoutMessage: "noop" });
        } catch(e) {
          links = [];
        }
      }

      if (links.length === 0) {
        // If we waited 15 seconds and it's STILL explicitly 0, we're definitely out of slips.
        sendLog(`Complete: all T5008 slips deleted. Total deleted: ${deletedCount}/${totalCount}.`);
        return;
      }

      const target = links[0];
      const label = getRowLabelFromDeleteLink(target);
      const ts = new Date().toISOString();
      sendLog(`Attempt ${ts} (${deletedCount + 1}/${totalCount}): deleting "${label}"`);

      try {
        userClick(target);

        const yes = await waitForConfirmation();
        sendLog(`Confirmation loaded for "${label}". Clicking Yes.`);
        userClick(yes);

        await waitForListPage();
        
        deletedCount++;
        sendLog(`Success: deleted "${label}". (Total deleted: ${deletedCount}/${totalCount})`);
        
        failureCount = 0;
        const waitTime = Math.floor(Math.random() * 5000) + 10000; // 10-15 seconds
        sendLog(`Waiting ${Math.round(waitTime / 1000)}s for backend recalculation...`);
        await delay(waitTime);
      } catch (err) {
        failureCount += 1;
        sendLog(`Error deleting "${label}": ${err.message}`);

        if (failureCount >= 2) {
          sendLog("Aborting after repeated failures.");
          sendLog("Manual next steps:");
          sendLog("1. Refresh the TurboTax tab.");
          sendLog("2. Verify which T5008 slips remain.");
          sendLog("3. Run Dry Run again before retrying.");
          return;
        }

        const backoff = 1500 * failureCount;
        sendLog(`Retrying after ${backoff} ms...`);
        await delay(backoff);
      }
    }
  }

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (!isInterviewPage()) {
      sendResponse({ ok: false, message: "Not on TurboTax secure interview page." });
      return;
    }

    if (request.action === "PING") {
      const links = getDeleteLinks();
      sendResponse({
        ok: true,
        count: links.length,
        url: location.href
      });
      return;
    }

    if (request.action === "DRY_RUN") {
      dryRun()
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, message: err.message }));
      return true;
    }

    if (request.action === "START_DELETE") {
      startDelete()
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, message: err.message }));
      return true;
    }

    sendResponse({ ok: false, message: "Unknown action." });
  });

  sendLog("Content script loaded.");
})();