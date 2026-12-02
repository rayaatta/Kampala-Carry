# Kampala Carry — White Canvas Fix

This package replaces the previous white-map build. Extract the ZIP and keep **index.html**, **style.css**, and **script.js** together in the same project folder. The archive deliberately places these files at the ZIP root so the HTML stylesheet reference resolves correctly.

## Important
- The HTML loads `style.css?v=white-canvas-20261202` to bypass stale browser caches.
- The in-page fallback also forces the page canvas and major content sections to white.
- `#F5F4F0` is reserved for product image wells, quick-view product imagery and cart product thumbnails.
- Keep the existing `images/` directory alongside these files.
- After replacing files on a hosted site, perform a hard refresh (Ctrl+Shift+R on Windows/Linux, Cmd+Shift+R on macOS). If your hosting/CDN has its own cache, purge that cache too.

## Files
- `index.html` — page structure and cache-busted stylesheet reference
- `style.css` — existing styling plus final white-canvas rules
- `script.js` — existing shopping, delivery-zone, quick-view and checkout logic
