# Angular Peek Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome extension that overlays colored borders and labels on all Angular components in the current page DOM.

**Architecture:** Popup-based toggle + settings. Content scripts use IIFE namespace pattern (`window.__angularPeek`). Background service worker handles content script injection and badge state. Scanner, overlay, and orchestrator are separate files with clear boundaries.

**Tech Stack:** Vanilla JavaScript (IIFE), Chrome Extension Manifest V3, chrome.storage.sync

---

## File Structure

```
angular-peek/
  manifest.json
  background.js
  content/
    scanner.js        # DOM scanning: find Angular components, calc depth
    overlay.js        # Render borders, labels, manage overlay lifecycle
    index.js          # Entry point: orchestrate scan + overlay, MutationObserver
  popup/
    popup.html        # Toggle button + settings UI
    popup.js          # Toggle logic + blocklist management
    popup.css         # Popup styles
  images/
    icon-16.png
    icon-32.png
    icon-48.png
    icon-128.png
```

**Key design decisions:**
- Content scripts use `window.__angularPeek` IIFE namespace (Chrome content scripts don't support ES module imports)
- Toggle lives in popup (popup and `onClicked` are mutually exclusive in Chrome extensions)
- Active state shown via badge text ("ON") instead of separate icon files
- Files injected in order: scanner → overlay → index

---

### Task 1: Project Scaffolding

**Files:**
- Create: `manifest.json`
- Create: `background.js`
- Create: `popup/popup.html`
- Create: `popup/popup.js`
- Create: `popup/popup.css`
- Create: `images/icon-16.png`, `images/icon-32.png`, `images/icon-48.png`, `images/icon-128.png`

- [ ] **Step 1: Create project directory structure**

```bash
cd /Users/brian/Documents/personal/angular-peek
mkdir -p content popup images
```

- [ ] **Step 2: Create manifest.json**

```json
{
  "manifest_version": 3,
  "name": "Angular Peek",
  "description": "Visualize Angular components on any page with colored overlays",
  "version": "1.0.0",
  "icons": {
    "16": "images/icon-16.png",
    "32": "images/icon-32.png",
    "48": "images/icon-48.png",
    "128": "images/icon-128.png"
  },
  "action": {
    "default_popup": "popup/popup.html",
    "default_icon": {
      "16": "images/icon-16.png",
      "32": "images/icon-32.png",
      "48": "images/icon-48.png",
      "128": "images/icon-128.png"
    }
  },
  "background": {
    "service_worker": "background.js"
  },
  "permissions": [
    "activeTab",
    "scripting",
    "storage"
  ]
}
```

Note: No `content_scripts` in manifest — we use programmatic injection via `chrome.scripting.executeScript`.

- [ ] **Step 3: Create placeholder icons**

Generate solid-color PNG icons at 16x16, 32x32, 48x48, 128x128. Use an HTML canvas script or any image tool. Example using a Node.js one-liner:

```bash
node -e "
const { createCanvas } = require('canvas');
const fs = require('fs');
[16,32,48,128].forEach(s => {
  const c = createCanvas(s,s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4A90D9';
  ctx.fillRect(0,0,s,s);
  fs.writeFileSync('images/icon-'+s+'.png', c.toBuffer());
});
" 2>/dev/null || echo "Canvas not available — create placeholder PNGs manually or download simple colored squares"
```

If canvas isn't available, create simple 1-color PNG files by any means. These are placeholders.

- [ ] **Step 4: Create background.js**

```javascript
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
```

- [ ] **Step 5: Create popup files**

`popup/popup.html`:
```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="container">
    <h1>Angular Peek</h1>
    <button class="toggle-btn" id="toggle-btn">Activate</button>
    <p class="status" id="status"></p>
    <div class="divider"></div>
    <div class="settings">
      <div class="setting-row">
        <label for="blocklist">Blocked Prefixes</label>
      </div>
      <p class="hint">One prefix per line. Components matching these prefixes will be hidden.</p>
      <textarea id="blocklist" rows="6"></textarea>
      <button id="save">Save Settings</button>
      <span class="saved-msg" id="saved-msg">Saved!</span>
      <div class="divider"></div>
      <div class="setting-row">
        <input type="checkbox" id="show-all">
        <label for="show-all" class="checkbox-label">Show all components (disable filter)</label>
      </div>
    </div>
  </div>
  <script src="popup.js"></script>
</body>
</html>
```

`popup/popup.js`:
```javascript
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

  // Toggle button
  toggleBtn.addEventListener("click", function () {
    chrome.runtime.sendMessage({ type: "INJECT" }, function () {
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
```

`popup/popup.css`:
```css
body {
  width: 280px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px;
  margin: 0;
  padding: 16px;
}
h1 {
  font-size: 16px;
  margin: 0 0 8px;
}
.toggle-btn {
  width: 100%;
  padding: 10px;
  background: #4A90D9;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 4px;
}
.toggle-btn:hover {
  background: #3A7BC8;
}
.toggle-btn.active {
  background: #E06C75;
}
.toggle-btn.active:hover {
  background: #C55A63;
}
.status {
  color: #666;
  margin: 0 0 12px;
  font-size: 12px;
}
.divider {
  border-top: 1px solid #e0e0e0;
  margin: 12px 0;
}
label {
  display: block;
  font-weight: 600;
  margin-bottom: 2px;
}
.hint {
  color: #888;
  font-size: 11px;
  margin: 0 0 6px;
}
textarea {
  width: 100%;
  box-sizing: border-box;
  font-family: monospace;
  font-size: 12px;
  padding: 6px;
  margin: 0 0 8px;
  resize: vertical;
  border: 1px solid #ccc;
  border-radius: 4px;
}
#save {
  width: 100%;
  padding: 8px;
  background: #4A90D9;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 500;
}
#save:hover {
  background: #3A7BC8;
}
.saved-msg {
  display: none;
  color: #4A90D9;
  font-size: 12px;
  margin-left: 8px;
}
.setting-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.checkbox-label {
  font-weight: normal;
  font-size: 12px;
}
#show-all {
  margin: 0;
}
```

- [ ] **Step 6: Create empty content script placeholders**

Create empty files `content/scanner.js`, `content/overlay.js`, `content/index.js` with a comment `// Placeholder — implemented in Tasks 2-4`.

- [ ] **Step 7: Verify extension loads in Chrome**

1. Open `chrome://extensions`, enable Developer Mode
2. Click "Load unpacked", select `/Users/brian/Documents/personal/angular-peek`
3. Expected: Extension appears with name "Angular Peek", icon visible in toolbar
4. Click icon — popup opens with "Activate" button and settings

- [ ] **Step 8: Commit**

```bash
git add .
git commit -m "feat: scaffold Chrome extension with manifest, background, popup"
```

---

### Task 2: DOM Scanner

**Files:**
- Create: `content/scanner.js`

The scanner is a pure function module using IIFE namespace. It takes a DOM root element and a blocklist, returns a list of detected components with their metadata. No side effects, no DOM mutation.

- [ ] **Step 1: Write scanner.js**

```javascript
// content/scanner.js
// Pure DOM scanning — no side effects, no DOM mutation
window.__angularPeek = window.__angularPeek || {};

(function (AP) {
  function isAngularApp(doc) {
    if (doc.querySelector("[ng-version]")) return true;
    if (doc.querySelector(".ng-star-inserted")) return true;
    var allElements = doc.querySelectorAll("*");
    for (var i = 0; i < Math.min(allElements.length, 50); i++) {
      for (var j = 0; j < allElements[i].attributes.length; j++) {
        var attrName = allElements[i].attributes[j].name;
        if (attrName.startsWith("ng-") && attrName !== "ng-version") return true;
      }
    }
    return false;
  }

  function isWebComponent(tagName) {
    return !!window.customElements.get(tagName);
  }

  function isBlocked(componentName, blocklist) {
    return blocklist.some(function (prefix) {
      return componentName.startsWith(prefix);
    });
  }

  function getNestingDepth(element, componentTags) {
    var depth = 0;
    var parent = element.parentElement;
    while (parent) {
      if (componentTags.has(parent.tagName.toLowerCase())) {
        depth++;
      }
      parent = parent.parentElement;
    }
    return depth;
  }

  function scanComponents(root, blocklist) {
    blocklist = blocklist || [];
    var allElements = root.querySelectorAll("*");
    var componentTags = new Set();

    // First pass: collect all custom element tag names (hyphenated, not Web Components)
    for (var i = 0; i < allElements.length; i++) {
      var tagName = allElements[i].tagName.toLowerCase();
      if (tagName.indexOf("-") !== -1 && !isWebComponent(tagName)) {
        componentTags.add(tagName);
      }
    }

    // Second pass: filter by blocklist, calculate depth
    var components = [];
    componentTags.forEach(function (tagName) {
      if (isBlocked(tagName, blocklist)) return;
      var elements = root.querySelectorAll(tagName);
      for (var j = 0; j < elements.length; j++) {
        var depth = getNestingDepth(elements[j], componentTags);
        components.push({ element: elements[j], name: tagName, depth: depth });
      }
    });

    return { components: components, componentTags: componentTags };
  }

  AP.isAngularApp = isAngularApp;
  AP.isBlocked = isBlocked;
  AP.getNestingDepth = getNestingDepth;
  AP.scanComponents = scanComponents;
})(window.__angularPeek);
```

- [ ] **Step 2: Manually test scanner on an Angular page**

1. Navigate to an Angular app (e.g., material.angular.io)
2. Open DevTools console, paste the scanner.js code
3. Run `window.__angularPeek.scanComponents(document.body, ["mat-", "cdk-"])`
4. Verify: returns object with `components` array containing correct names and depths

- [ ] **Step 3: Commit**

```bash
git add content/scanner.js
git commit -m "feat: add DOM scanner for Angular component detection"
```

---

### Task 3: Overlay Renderer

**Files:**
- Create: `content/overlay.js`

The renderer takes component data from the scanner and creates/removes DOM overlays. It owns the visual presentation only.

- [ ] **Step 1: Write overlay.js**

```javascript
// content/overlay.js
// Visual overlay rendering — borders and labels
window.__angularPeek = window.__angularPeek || {};

(function (AP) {
  var COLORS = ["#4A90D9", "#7B61FF", "#E06C75", "#61AFEF", "#98C379"];
  var CONTAINER_ATTR = "data-angular-peek-root";

  function getContainer(doc) {
    var container = doc.querySelector("[" + CONTAINER_ATTR + "]");
    if (!container) {
      container = doc.createElement("div");
      container.setAttribute(CONTAINER_ATTR, "");
      container.style.cssText =
        "position:fixed !important;" +
        "top:0 !important;left:0 !important;" +
        "width:0 !important;height:0 !important;" +
        "pointer-events:none !important;" +
        "z-index:2147483647 !important;";
      doc.body.appendChild(container);
    }
    return container;
  }

  function createLabel(name, depth, rect) {
    var label = document.createElement("div");
    var color = COLORS[depth % COLORS.length];
    var offsetX = depth * 8;
    label.style.cssText =
      "position:fixed !important;" +
      "top:" + rect.top + "px !important;" +
      "left:" + (rect.left + offsetX) + "px !important;" +
      "background:" + color + "CC !important;" +
      "color:white !important;" +
      "font-family:monospace !important;" +
      "font-size:11px !important;" +
      "padding:2px 6px !important;" +
      "border-radius:3px 3px 0 0 !important;" +
      "pointer-events:none !important;" +
      "z-index:2147483647 !important;" +
      "white-space:nowrap !important;" +
      "line-height:1.4 !important;" +
      "margin:0 !important;border:none !important;" +
      "box-shadow:none !important;" +
      "max-width:" + rect.width + "px !important;" +
      "overflow:hidden !important;" +
      "text-overflow:ellipsis !important;";
    label.textContent = "<" + name + ">";
    return label;
  }

  function createBorder(rect, depth) {
    var color = COLORS[depth % COLORS.length];
    var border = document.createElement("div");
    border.style.cssText =
      "position:fixed !important;" +
      "top:" + rect.top + "px !important;" +
      "left:" + rect.left + "px !important;" +
      "width:" + rect.width + "px !important;" +
      "height:" + rect.height + "px !important;" +
      "border:2px solid " + color + " !important;" +
      "pointer-events:none !important;" +
      "z-index:2147483646 !important;" +
      "margin:0 !important;padding:0 !important;" +
      "background:transparent !important;" +
      "box-sizing:border-box !important;";
    return border;
  }

  function renderOverlays(components) {
    clearOverlays();
    var container = getContainer(document);
    for (var i = 0; i < components.length; i++) {
      var comp = components[i];
      var rect = comp.element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      container.appendChild(createBorder(rect, comp.depth));
      container.appendChild(createLabel(comp.name, comp.depth, rect));
    }
  }

  function clearOverlays() {
    var container = document.querySelector("[" + CONTAINER_ATTR + "]");
    if (container) container.remove();
  }

  function showNotification(message) {
    var notification = document.createElement("div");
    notification.style.cssText =
      "position:fixed !important;" +
      "top:12px !important;right:12px !important;" +
      "background:#333 !important;color:white !important;" +
      "font-family:-apple-system,sans-serif !important;" +
      "font-size:13px !important;" +
      "padding:8px 16px !important;" +
      "border-radius:6px !important;" +
      "z-index:2147483647 !important;" +
      "pointer-events:none !important;" +
      "box-shadow:0 2px 8px rgba(0,0,0,0.3) !important;";
    notification.textContent = "Angular Peek: " + message;
    document.body.appendChild(notification);
    setTimeout(function () { notification.remove(); }, 3000);
  }

  AP.renderOverlays = renderOverlays;
  AP.clearOverlays = clearOverlays;
  AP.showNotification = showNotification;
})(window.__angularPeek);
```

- [ ] **Step 2: Manually test overlay rendering**

1. On an Angular page, paste scanner.js then overlay.js code in DevTools console
2. Run `window.__angularPeek.renderOverlays([{element: document.querySelector("app-root"), name: "app-root", depth: 0}])`
3. Verify: blue border and label `<app-root>` appear around the element
4. Run `window.__angularPeek.clearOverlays()` — verify overlays disappear

- [ ] **Step 3: Commit**

```bash
git add content/overlay.js
git commit -m "feat: add overlay renderer with colored borders and labels"
```

---

### Task 4: Content Script Orchestrator

**Files:**
- Create: `content/index.js`

Wires scanner and overlay together. Handles activation toggle, MutationObserver, scroll/resize updates, storage change listener, and message passing.

- [ ] **Step 1: Write index.js**

```javascript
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

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(debouncedRefresh);
    observer.observe(document.body, { childList: true, subtree: true });

    // Update overlays on scroll and resize
    window.addEventListener("scroll", debouncedRefresh, true);
    window.addEventListener("resize", debouncedRefresh);
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    clearTimeout(debounceTimer);
    window.removeEventListener("scroll", debouncedRefresh, true);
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
```

- [ ] **Step 2: Load extension and test end-to-end**

1. Go to `chrome://extensions`, reload Angular Peek
2. Navigate to a public Angular site (e.g., material.angular.io)
3. Click the Angular Peek toolbar icon → popup opens
4. Click "Activate"
5. Expected: colored borders and labels appear on all non-blocked components
6. Scroll the page — overlays should update positions
7. Click "Deactivate" — overlays disappear
8. Verify badge shows "ON" when active, empty when inactive

- [ ] **Step 3: Commit**

```bash
git add content/index.js
git commit -m "feat: add content script orchestrator with toggle, observer, and scroll/resize handling"
```

---

### Task 5: End-to-End Testing on Real Angular Apps

**Files:** No new files — verification only.

- [ ] **Step 1: Test on Angular Material docs (material.angular.io)**

1. Navigate to https://material.angular.io
2. Click Angular Peek icon → popup opens
3. Click "Activate"
4. Verify: components appear with colored borders and labels
5. Verify: `mat-*` components are NOT shown (default blocklist)
6. Click "Deactivate" — overlays disappear cleanly

- [ ] **Step 2: Test on a non-Angular site**

1. Navigate to any non-Angular site (e.g., google.com)
2. Click "Activate"
3. Verify: notification appears saying "No Angular app detected"
4. Verify: no overlays rendered

- [ ] **Step 3: Test with custom blocklist**

1. Open popup, add `app-` to blocklist textarea, click "Save Settings"
2. Activate on Angular site
3. Verify: `app-*` components are now hidden
4. Remove `app-` from blocklist, save
5. Verify: `app-*` components visible again (storage change listener triggers refresh)

- [ ] **Step 4: Test "Show all" toggle**

1. Open popup, check "Show all components (disable filter)"
2. Verify: all components including `mat-*` now visible on active page
3. Uncheck it — verify: blocked components disappear

- [ ] **Step 5: Test SPA navigation**

1. On an Angular SPA, activate Angular Peek
2. Navigate to a different route within the app
3. Verify: overlays update correctly after DOM changes (debounced)
4. Verify: no stale overlays from previous route

- [ ] **Step 6: Test deeply nested components**

1. Find a page with 3+ levels of nested components
2. Activate Angular Peek
3. Verify: each nesting level gets a different color (cycles through 5 colors)
4. Verify: labels offset progressively (8px per level), not all stacking on top of each other

- [ ] **Step 7: Test scroll and resize**

1. Activate on a scrollable Angular page
2. Scroll down — verify overlays move with their components (not stuck at old positions)
3. Resize browser window — verify overlays reposition

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "chore: end-to-end testing verification complete"
```
