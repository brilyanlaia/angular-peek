# Angular Peek

A Chrome extension that visualizes Angular components on any page. When activated, it overlays every Angular component boundary with a colored border and label showing the component name.

Works in both development and production builds. No Angular DevTools dependency.

## Features

- **Instant component identification** — colored borders and labels on all Angular components
- **Depth-aware coloring** — 5-color cycle based on nesting depth
- **Configurable blocklist** — hide third-party library components (Angular Material, PrimeNG, etc.)
- **Show all toggle** — temporarily disable filtering
- **Live updates** — overlays update on DOM changes, scroll, and resize
- **Works in production** — uses DOM heuristics, no Angular internal APIs

## Installation

### From source (development)

1. Clone this repo
2. Open `chrome://extensions` in Chrome
3. Enable **Developer mode** (top right)
4. Click **Load unpacked**
5. Select the project folder

## Usage

1. Navigate to any Angular application
2. Click the Angular Peek icon in the toolbar
3. Click **Activate** in the popup
4. Component borders and labels appear on the page
5. Click **Deactivate** to remove overlays

### Settings

- **Blocked Prefixes** — add component prefixes to hide (default: `mat-`, `p-`, `ng-`, `cdk-`, `ngx-`)
- **Show all components** — checkbox to temporarily show everything including third-party

## How It Works

The extension scans the DOM for custom elements (tags containing hyphens) and overlays colored borders with component name labels. It auto-detects Angular apps by checking for `ng-version` attributes and other Angular-specific DOM markers.

## Tech Stack

- Vanilla JavaScript (IIFE pattern)
- Chrome Extension Manifest V3
- CSS with `!important` for style isolation

## License

MIT
