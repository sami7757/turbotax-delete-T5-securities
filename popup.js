document.addEventListener("DOMContentLoaded", async () => {
  const statusEl = document.getElementById("status");
  const confirmInput = document.getElementById("confirmInput");
  const dryRunCheckbox = document.getElementById("dryRunCheckbox");
  const btnRefresh = document.getElementById("btnRefresh");
  const btnDryRun = document.getElementById("btnDryRun");
  const btnStart = document.getElementById("btnStart");
  const logArea = document.getElementById("logArea");

  function log(msg) {
    const ts = new Date().toLocaleTimeString();
    logArea.textContent += `\n[${ts}] ${msg}`;
    logArea.scrollTop = logArea.scrollHeight;
  }

  function setStatus(msg, isError = false) {
    statusEl.textContent = msg;
    statusEl.style.color = isError ? "#b00020" : "#1b5e20";
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message && message.type === "LOG") {
      log(message.message);
    }
  });

  confirmInput.addEventListener("input", () => {
    if (confirmInput.value === "DELETE") {
      btnStart.classList.add("enabled");
    } else {
      btnStart.classList.remove("enabled");
    }
  });

  async function getActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs[0];
  }

  async function sendToTab(tabId, payload) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, payload, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(response);
      });
    });
  }

  async function detect() {
    try {
      const tab = await getActiveTab();
      if (!tab || !tab.url) {
        setStatus("No active tab found.", true);
        return null;
      }

      if (!/^https:\/\/[^/]+\.turbotaxonline\.intuit\.com\/secure\/interview/.test(tab.url)) {
        setStatus("Not on TurboTax secure interview page.", true);
        return null;
      }

      const response = await sendToTab(tab.id, { action: "PING" });
      if (!response) {
        setStatus("No response from page.", true);
        return null;
      }

      if (!response.ok) {
        setStatus(response.message || "Page detected, but T5008 list not found.", true);
        return response;
      }

      const total = response.count;
      const deletions = Math.max(0, total - 1);
      setStatus(`Detected ${total} T5008 row(s). Will delete ${deletions}.`);
      log(`Detected ${total} delete link(s); planned deletions: ${deletions}.`);
      return response;
    } catch (err) {
      setStatus(`Could not communicate with the page: ${err.message}`, true);
      log(`Communication error: ${err.message}`);
      log("Try reloading the TurboTax tab once, then reopen the extension popup.");
      return null;
    }
  }

  btnRefresh.addEventListener("click", detect);

  btnDryRun.addEventListener("click", async () => {
    try {
      const tab = await getActiveTab();
      log("Starting dry run...");
      await sendToTab(tab.id, { action: "DRY_RUN" });
    } catch (err) {
      log(`Dry run failed: ${err.message}`);
    }
  });

  btnStart.addEventListener("click", async () => {
    if (confirmInput.value !== "DELETE") {
      return;
    }

    try {
      const tab = await getActiveTab();
      btnStart.classList.remove("enabled");
      btnStart.disabled = true;
      btnDryRun.disabled = true;
      btnRefresh.disabled = true;
      confirmInput.disabled = true;
      dryRunCheckbox.disabled = true;

      const mode = dryRunCheckbox.checked ? "dry-run" : "live";
      log(`Starting ${mode} execution...`);

      await sendToTab(tab.id, {
        action: dryRunCheckbox.checked ? "DRY_RUN" : "START_DELETE"
      });
    } catch (err) {
      log(`Start failed: ${err.message}`);
    }
  });

  await detect();
});