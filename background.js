// background.js
var CONTENT_SCRIPTS = [
  "content/scanner.js",
  "content/overlay.js",
  "content/index.js"
];

// Listen for messages from popup to inject content scripts
chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message.type === "INJECT") {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs[0]) { sendResponse({ success: false }); return; }
      chrome.scripting.executeScript({
        target: { tabId: tabs[0].id },
        files: CONTENT_SCRIPTS
      }, function () {
        sendResponse({ success: true });
      });
    });
    return true; // async sendResponse
  }

  if (message.type === "SET_BADGE") {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs[0]) return;
      chrome.action.setBadgeText({ tabId: tabs[0].id, text: message.active ? "ON" : "" });
      chrome.action.setBadgeBackgroundColor({ tabId: tabs[0].id, color: "#4A90D9" });
    });
  }

  if (message.type === "QUERY_STATE") {
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      if (!tabs[0]) { sendResponse({ active: false }); return; }
      chrome.tabs.sendMessage(tabs[0].id, { type: "GET_STATE" }, function (response) {
        if (chrome.runtime.lastError) {
          sendResponse({ active: false });
        } else {
          sendResponse(response);
        }
      });
    });
    return true; // async sendResponse
  }
});
