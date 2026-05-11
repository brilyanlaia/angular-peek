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
    if (!window.customElements) return false;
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