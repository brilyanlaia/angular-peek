// content/index.js
// Orchestrator: wires scanner + overlay, handles activation lifecycle
window.__angularPeek = window.__angularPeek || {};

(function (AP) {
  var isActive = false;
  var observer = null;
  var debounceTimer = null;
  var DEBOUNCE_MS = 50;

  var DEFAULT_BLOCKLIST = ["mat-", "p-", "ng-", "cdk-", "ngx-"];

  function getBlocklist() {
    return new Promise(function (resolve) {
      chrome.storage.sync.get({ blocklist: DEFAULT_BLOCKLIST, showAll: false }, function (result) {
        if (result.showAll) {
          resolve([]);
        } else {
          resolve(result.blocklist);
        }
      });
    });
  }

  function refresh() {
    if (!isActive) return;
    if (!AP.isAngularApp(document)) {
      AP.clearOverlays();
      AP.showNotification("No Angular app detected");
      isActive = false;
      return;
    }
    getBlocklist().then(function (blocklist) {
      var result = AP.scanComponents(document.body, blocklist);
      AP.renderOverlays(result.components);
    });
  }

  function debouncedRefresh() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(refresh, DEBOUNCE_MS);
  }

  function reposition() {
    AP.repositionOverlays();
  }

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(debouncedRefresh);
    observer.observe(document.body, { childList: true, subtree: true });

    // Only reposition overlays on scroll/resize (no re-scan)
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", debouncedRefresh);
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    clearTimeout(debounceTimer);
    window.removeEventListener("scroll", reposition, true);
    window.removeEventListener("resize", debouncedRefresh);
  }

  function activate() {
    isActive = true;
    refresh();
    startObserver();
  }

  function deactivate() {
    isActive = false;
    stopObserver();
    AP.clearOverlays();
  }

  function toggle() {
    if (isActive) {
      deactivate();
    } else {
      activate();
    }
    return isActive;
  }

  // Listen for storage changes (blocklist or showAll updated from popup)
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === "sync" && isActive) {
      refresh();
    }
  });

  // Message handlers
  chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (message.type === "TOGGLE") {
      var active = toggle();
      sendResponse({ active: active });
    }
    if (message.type === "GET_STATE") {
      sendResponse({ active: isActive });
    }
  });
})(window.__angularPeek);
