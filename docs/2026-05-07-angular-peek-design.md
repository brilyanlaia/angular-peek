# Angular Peek — Chrome Extension Design

## Overview

A Chrome extension that visualizes Angular components on any page. When activated, it overlays every Angular component boundary with a colored border and label showing the component name. The goal is instant component identification — no hunting through DevTools.

Works in both development and production builds. No Angular DevTools dependency.

## Component Detection

### Element Selectors

Scan the DOM for all custom elements containing a hyphen (e.g., `<app-header>`, `<mat-button>`). This catches all Angular component selectors since the HTML spec requires a hyphen for custom elements. Also detect `<ng-component>` tags (Angular's auto-generated tag for selectorless components).

Exclude:
- Registered Web Components (checked via `window.customElements.get(tagName)`)

Note: Standard HTML elements do not contain hyphens, so the hyphen rule inherently excludes them.

### Attribute Selectors

Attribute selector detection is a best-effort feature. On pages that pass the Angular auto-detection check, scan elements for camelCase attributes that:
- Are not native HTML attributes
- Are not prefixed with `data-`, `aria-`, `on`, or `class`
- Are not known framework attributes (e.g., `ngIf`, `ngFor`, `ngClass`, `ngStyle`, `routerLink`, etc.)

Maintain a curated exclusion list of known Angular directive/built-in attribute names. This list can be expanded over time.

### Angular Auto-Detection

Check for Angular presence via:
- `[ng-version]` attribute on root element
- `ng-` prefixed attributes in the DOM
- `ng-star-inserted` class patterns

If none found, display "No Angular app detected" message.

### Known Limitations

- Components using `ViewEncapsulation.Native` or `ShadowRoot` are not detectable — overlay borders cannot pierce shadow boundaries, and `querySelectorAll` does not find elements inside shadow roots.
- Attribute selector detection may produce false positives on mixed-framework pages. Element selectors are the primary and most reliable detection method.

## Filtering via Prefix Blocklist

### Default Blocked Prefixes

| Prefix | Library |
|--------|---------|
| `mat-` | Angular Material |
| `p-` | PrimeNG |
| `ng-` | ng-select, ng-bootstrap |
| `cdk-` | Angular CDK |
| `ngx-` | ngx-* libraries |

### Behavior

- Components starting with a blocked prefix are not overlaid
- Users can add/remove prefixes via the popup settings UI
- "Show all" toggle to temporarily disable the filter

## Overlay UI

### Activation

- Toggle on/off via Chrome extension icon
- Overlays appear immediately when activated
- Overlays removed when deactivated

### Visual Design

- Each detected component gets a **colored border** around its DOM boundary
- Component name displayed as a **small label** near the top-left corner of the boundary
- Labels have semi-transparent background to avoid blocking content
- **Color-coded by nesting depth** — 5-color cycle based on the number of ancestor Angular components (not DOM depth). Colors: `#4A90D9`, `#7B61FF`, `#E06C75`, `#61AFEF`, `#98C379`. Outermost component = color 1, each nested level cycles to the next color.
- **Label offset by nesting depth** — each nested label shifts right by 8px to prevent stacking. If a label would overflow its component boundary, it wraps to the next available position.

### Label Format

- Element selectors: display the tag name as-is (e.g., `app-header`)
- Attribute selectors: display the attribute name (e.g., `appHighlight`)
- Labels use monospace font, 11px, semi-transparent dark background with white text

### Nested Components

- Each component gets its own border and label independently
- Color-coding and label offset help distinguish boundaries when components overlap

### CSS Isolation

Overlay elements are created with inline styles and high-specificity selectors using `!important` declarations to resist page CSS overrides. All overlay elements are created inside a container element with a unique `data-angular-peek-root` attribute.

### Performance

- DOM scan runs once on activation
- `MutationObserver` watches for DOM changes and updates overlays incrementally
- MutationObserver callbacks are debounced (50ms) to batch rapid DOM changes
- No full page re-scan on every DOM change

### SPA Navigation

On Angular SPAs, route navigation destroys and recreates large DOM subtrees. The MutationObserver catches these changes via debounced batching. If a full-page DOM swap is detected (e.g., the root Angular component is removed and re-added), clear all overlays and perform a fresh scan.

## Architecture

### Chrome Extension Structure

- **Manifest V3** — current Chrome extension standard
- **Content script** — handles DOM scanning, overlay rendering, MutationObserver
- **Background service worker** — handles extension icon toggle, communicates activation state to content script
- **Popup** — settings UI for managing the prefix blocklist

### Data Flow

1. User clicks extension icon → background script sends "activate" message and programmatically injects content script via `chrome.scripting.executeScript`
2. Content script scans DOM, builds component map, renders overlays
3. MutationObserver watches for DOM changes, updates overlays incrementally
4. User clicks icon again → "deactivate" message → content script removes all overlay elements, disconnects MutationObserver, and releases references for garbage collection

### Storage

- Prefix blocklist stored in `chrome.storage.sync`
- Persists across tabs and sessions
- No data sent externally — everything runs locally

### Permissions

- `activeTab` — access current page DOM
- `scripting` — programmatically inject content scripts
- `storage` — persist blocklist settings

### Error Handling

- **CSP blocks inline styles**: Fall back to creating overlay elements inside a Shadow DOM root attached to the page. If Shadow DOM is also blocked, show a browser notification explaining the limitation.
- **Storage unavailable**: Use default blocklist values and continue operating. Show a subtle notification that settings won't persist.
- **Content script injection failure**: Show a browser notification with the error. Common on chrome:// URLs and Chrome Web Store pages.

## Tech Stack

- Vanilla JavaScript (no framework overhead needed)
- Chrome Extension Manifest V3
- CSS for overlays and labels (inline styles with `!important` for isolation)
