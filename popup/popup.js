var DEFAULT_BLOCKLIST = ["mat-", "p-", "ng-", "cdk-", "ngx-"];

document.addEventListener("DOMContentLoaded", function () {
  var toggleBtn = document.getElementById("toggle-btn");
  var statusEl = document.getElementById("status");
  var textarea = document.getElementById("blocklist");
  var saveBtn = document.getElementById("save");
  var savedMsg = document.getElementById("saved-msg");
  var showAllCheckbox = document.getElementById("show-all");

  // Load blocklist
  chrome.storage.sync.get({ blocklist: DEFAULT_BLOCKLIST, showAll: false }, function (result) {
    textarea.value = result.blocklist.join("\n");
    showAllCheckbox.checked = result.showAll;
  });

  // Query current state from content script
  chrome.runtime.sendMessage({ type: "QUERY_STATE" }, function (response) {
    if (response && response.active) {
      toggleBtn.textContent = "Deactivate";
      toggleBtn.classList.add("active");
      statusEl.textContent = "Active on current page";
    } else {
      toggleBtn.textContent = "Activate";
      toggleBtn.classList.remove("active");
      statusEl.textContent = "Inactive";
    }
  });

  function sendToggle() {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs[0]) return;
      chrome.tabs.sendMessage(tabs[0].id, { type: "TOGGLE" }, function (response) {
        if (response) {
          var active = response.active;
          toggleBtn.textContent = active ? "Deactivate" : "Activate";
          toggleBtn.classList.toggle("active", active);
          statusEl.textContent = active ? "Active on current page" : "Inactive";
          chrome.runtime.sendMessage({ type: "SET_BADGE", active: active });
        }
      });
    });
  }

  // Toggle button — only inject on first activation
  toggleBtn.addEventListener("click", function () {
    // Try TOGGLE first (content scripts already loaded?)
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs[0]) return;
      chrome.tabs.sendMessage(tabs[0].id, { type: "TOGGLE" }, function (response) {
        if (chrome.runtime.lastError || !response) {
          // Content scripts not loaded yet — inject first, then toggle
          chrome.runtime.sendMessage({ type: "INJECT" }, function () {
            sendToggle();
          });
        } else {
          var active = response.active;
          toggleBtn.textContent = active ? "Deactivate" : "Activate";
          toggleBtn.classList.toggle("active", active);
          statusEl.textContent = active ? "Active on current page" : "Inactive";
          chrome.runtime.sendMessage({ type: "SET_BADGE", active: active });
        }
      });
    });
  });

  // Save blocklist
  saveBtn.addEventListener("click", function () {
    var prefixes = textarea.value
      .split("\n")
      .map(function (line) { return line.trim(); })
      .filter(function (line) { return line.length > 0; });
    chrome.storage.sync.set({ blocklist: prefixes }, function () {
      savedMsg.style.display = "inline";
      setTimeout(function () { savedMsg.style.display = "none"; }, 1500);
    });
  });

  // Show all toggle
  showAllCheckbox.addEventListener("change", function () {
    chrome.storage.sync.set({ showAll: showAllCheckbox.checked });
  });
});
