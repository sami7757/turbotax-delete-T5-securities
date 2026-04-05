chrome.runtime.onInstalled.addListener(() => {
  console.log("TurboTax T5008 Bulk Deleter installed.");
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "CLICK_IN_MAIN" && sender.tab) {
    chrome.scripting.executeScript({
      target: { tabId: sender.tab.id },
      world: "MAIN",
      func: (id) => {
        const el = document.getElementById(id);
        if (el) {
          try { el.scrollIntoView({ behavior: "auto", block: "center" }); } catch (e) {}

          const rect = el.getBoundingClientRect();
          const cx = rect.left + (rect.width / 2);
          const cy = rect.top + (rect.height / 2);

          const events = ['mousedown', 'mouseup', 'click'];
          events.forEach(type => {
            try {
              el.dispatchEvent(new MouseEvent(type, {
                view: window, bubbles: true, cancelable: true, clientX: cx, clientY: cy, buttons: 1
              }));
            } catch (_) {}
          });

          if (typeof el.click === 'function') {
            try { el.click(); } catch (_) {}
          }
        }
      },
      args: [request.elementId]
    }).catch(e => console.error("Scripting error: ", e));
  }
});