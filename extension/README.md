# TrustPull browser side panel (Chromium)

This Manifest V3 prototype supports Chrome and Edge. It asks for `activeTab` and `sidePanel` only and sends the public GitHub URL to the TrustPull API when the user clicks Analyze. It does not execute repository files or request private GitHub access.

For local development, run the TrustPull server and load this folder as an unpacked extension from `chrome://extensions` with Developer mode enabled. Before publishing, change `API_BASE` in `sidepanel.js` to the deployed HTTPS API origin and update `host_permissions` in `manifest.json` to that exact origin. Firefox and Safari need their own browser-specific extension packaging and review.
