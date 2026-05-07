# Angular Peek — Chrome Extension Design

## Overview

A Chrome extension that visualizes Angular components on any page. When activated, it overlays every Angular component boundary with a colored border and label showing the component name. The goal is instant component identification — no hunting through DevTools.

Works in both development and production builds. No Angular DevTools dependency.

## Component Detection

### Element Selectors

Scan the DOM for all custom elements containing a hyphen (e.g., `<app-header>`, `<mat-button>`). This catches all Angular component selectors since the HTML spec requires a hyphen for custom elements.

Exclude:
- Standard HTML elements
- Registered Web Components (checked via `window.customElements.get(tagName)`)

### Attribute Selectors

Scan for non-standard camelCase attributes on elements that are not native HTML attributes.

### Angular Auto-Detection

Check for Angular presence via:
- `[ng-version]` attribute on root element
- `ng-` prefixed attributes in the DOM
- `ng-star-inserted` class patterns

If none found, display "No Angular app detected" message.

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
- Users can add/remove prefixes via extension settings
- "Show all" toggle to temporarily disable the filter

## Overlay UI

### Activation

- Toggle on/off via Chrome extension icon
- Overlays appear immediately when activated
- Overlays removed when deactivated

### Visual Design

- Each detected component gets a **colored border** around its DOM boundary
- Component name displayed as a **small label at the top-left corner** of the boundary
- Labels have semi-transparent background to avoid blocking content
- **Color-coded by nesting depth** — 4-5 color cycle to visually distinguish overlapping components (outermost = color 1, next nested = color 2, etc.)

### Nested Components

- Each component gets its own border and label independently
- Color-coding helps distinguish boundaries when components overlap

### Performance

- DOM scan runs once on activation
- `MutationObserver` watches for DOM changes and updates overlays incrementally
- No full page re-scan on every DOM change

## Architecture

### Chrome Extension Structure

- **Manifest V3** — current Chrome extension standard
- **Content script** — handles DOM scanning, overlay rendering, MutationObserver
- **Background service worker** — handles extension icon toggle, communicates activation state to content script
- **Popup (optional)** — minimal settings UI for managing the prefix blocklist

### Data Flow

1. User clicks extension icon → background script sends "activate" message to content script
2. Content script scans DOM, builds component map, renders overlays
3. MutationObserver watches for DOM changes, updates overlays incrementally
4. User clicks icon again → "deactivate" message → content script removes all overlays and disconnects observer

### Storage

- Prefix blocklist stored in `chrome.storage.sync`
- Persists across tabs and sessions
- No data sent externally — everything runs locally

### Permissions

- `activeTab` — access current page DOM
- `storage` — persist blocklist settings

## Tech Stack

- Vanilla JavaScript (no framework overhead needed)
- Chrome Extension Manifest V3
- CSS for overlays and labels
