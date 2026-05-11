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

  var cachedComponents = [];

  function renderOverlays(components) {
    clearOverlays();
    cachedComponents = components;
    var container = getContainer(document);
    for (var i = 0; i < components.length; i++) {
      var comp = components[i];
      var rect = comp.element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      container.appendChild(createBorder(rect, comp.depth));
      container.appendChild(createLabel(comp.name, comp.depth, rect));
    }
  }

  function repositionOverlays() {
    var container = document.querySelector("[" + CONTAINER_ATTR + "]");
    if (!container) return;
    var children = container.children;
    var compIdx = 0;
    for (var i = 0; i < cachedComponents.length; i++) {
      var comp = cachedComponents[i];
      var rect = comp.element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        if (children[compIdx]) children[compIdx].style.display = "none !important";
        if (children[compIdx + 1]) children[compIdx + 1].style.display = "none !important";
        compIdx += 2;
        continue;
      }
      var color = COLORS[comp.depth % COLORS.length];
      var offsetX = comp.depth * 8;
      // Update border
      if (children[compIdx]) {
        children[compIdx].style.display = "";
        children[compIdx].style.top = rect.top + "px";
        children[compIdx].style.left = rect.left + "px";
        children[compIdx].style.width = rect.width + "px";
        children[compIdx].style.height = rect.height + "px";
      }
      // Update label
      if (children[compIdx + 1]) {
        children[compIdx + 1].style.display = "";
        children[compIdx + 1].style.top = rect.top + "px";
        children[compIdx + 1].style.left = (rect.left + offsetX) + "px";
        children[compIdx + 1].style.maxWidth = rect.width + "px";
      }
      compIdx += 2;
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
  AP.repositionOverlays = repositionOverlays;
  AP.clearOverlays = clearOverlays;
  AP.showNotification = showNotification;
})(window.__angularPeek);