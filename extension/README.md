# TrustPull browser extension

TrustPull's browser extension is a Manifest V3 **development prototype** that opens a side panel on public GitHub repository pages. It lets you review repository context and send a repository URL to the local TrustPull API for analysis without leaving GitHub.

The extension currently supports **Google Chrome and Microsoft Edge** on macOS and Windows. It is not published in either browser's extension store. Safari and Firefox need separate packages and browser-specific testing.

## Requirements

- macOS or Windows 10/11.
- A current version of Chrome or Edge.
- Python 3.9 or later and the `certifi` dependency for the local website and API.
- Internet access so the API can query public GitHub, OSV, and available Scorecard data.

## Start the local API

The extension connects to `http://127.0.0.1:4173` by default. Start the TrustPull server and leave its terminal open while using the extension.

### macOS

From Terminal, in the repository folder:

```sh
python3 -m pip install -r requirements.txt
python3 server.py
```

### Windows

From PowerShell, in the repository folder:

```powershell
py -m pip install -r requirements.txt
py server.py
```

The website is available at <http://127.0.0.1:4173>. The browser extension can use the API while this server is running. Press `Ctrl+C` in the terminal to stop it.

## Install in Chrome

These steps work on both macOS and Windows:

1. Start the TrustPull server.
2. Open <chrome://extensions>.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the repository's `extension` folder.
6. Open a public GitHub repository. Use the TrustPull icon to open the side panel.

## Install in Microsoft Edge

These steps work on both macOS and Windows:

1. Start the TrustPull server.
2. Open <edge://extensions>.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select the repository's `extension` folder.
6. Open a public GitHub repository. Use the TrustPull icon to open the side panel.

If the icon is hidden, open the browser's Extensions menu and pin TrustPull. If the side panel cannot reach the API, confirm the server is running at port 4173 and reload the extension from its extensions page.

## Permissions and data flow

The manifest requests `activeTab` and `sidePanel`. The extension reads the current public GitHub repository URL when you initiate analysis and sends that URL to the TrustPull API. It does not request private GitHub access, scrape repository page contents, or execute repository code. The API fetches selected public repository files and metadata for its bounded static checks. See the root [README](../README.md) for scan scope, limits, and security caveats.

## Configure for a hosted API

Before publishing or distributing a hosted build:

1. Deploy the API behind HTTPS.
2. Change `API_BASE` in `sidepanel.js` to the deployed API origin.
3. Update `host_permissions` in `manifest.json` to the exact API origin.
4. Review privacy, rate limiting, data retention, security, and browser-store requirements.
5. Package and test the extension separately for each browser and operating system you plan to support.

The current localhost permission is for development only. This prototype has not completed browser-store review or independent security testing.
