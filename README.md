# TrustPull

TrustPull is an early-stage repository review product. It analyzes selected files and metadata from public GitHub repositories before a developer installs or runs them. It also accepts small ZIP archives, compares a repository to an optional project goal and language, saves reports in the current browser, and includes a Chrome/Edge side-panel prototype.

## Preview screenshots

These screenshots show the current local UI preview. Plan prices are placeholders, and the browser extension view is a design preview rather than a published extension.

### Home and repository scan entry

![TrustPull home page and repository scan form](screenshots/trustpull-home.png)

### Browser extension preview

![TrustPull browser extension preview](screenshots/trustpull-extension.png)

### Plans preview

![TrustPull plans preview](screenshots/trustpull-plans.png)

## Run the website and API locally

Requires Python 3.9 or later. No Python packages are required.

```sh
python3 server.py
```

Open <http://127.0.0.1:4173>. The UI and API are served by one process. The API accepts `POST /api/scan` with JSON `{ "url": "https://github.com/owner/repo", "goal": "...", "stack": "Python" }`. `GET /api/health` reports local service status.

## What is implemented

- Public GitHub metadata and bounded source/configuration inspection (up to 2,000 eligible files and 32 MB of text per scan; generated/vendor folders are skipped). Candidate source files are fetched concurrently, and reports identify the analyzed commit, inspected-file count, candidate count, bytes reviewed, and whether a scan limit was reached. Checks cover install scripts, GitHub Actions risks, dangerous code sinks, PowerShell dynamic execution, encoded-data decoding, download-to-shell patterns, mining indicators, credential-shaped strings (evidence is redacted), license presence, archived status, and last push activity. These patterns are investigation leads, not proof of malicious intent.
- Exact-version dependency advisory lookups through OSV for supported npm, PyPI, crates.io, and Packagist lockfiles plus exact-pinned `requirements.txt`. Up to 120 locked package versions and 20 advisory details are considered per report. A failed advisory lookup is shown as unavailable, never as a clean result.
- Optional published OpenSSF Scorecard supply-chain result for GitHub repos. This is a precomputed result, may not exist for every repository, can be stale, and omits some checks depending on result source.
- ZIP review in memory, limited to 8 MB compressed, 32 MB expanded, 2,000 archive entries and selected text files, 512 KB per ordinary text file, and 2 MB per supported lockfile. The server does not execute or persist archive contents.
- Evidence-based reports with separate project-context clues: exact goal-word overlap, inspected stack evidence, and push-recency signals. TrustPull does not combine these into a misleading fit score or claim that a repository is necessary. Up to 30 reports are saved in the current browser's local storage.
- Browser extension prototype in `/extension` for Chrome and Edge.
- Google, Apple, email/password, and phone-code auth flows wired to Supabase. Configure before use as described in [AUTH_SETUP.md](AUTH_SETUP.md).

## Important limits before public launch

This is a functional MVP, not a production security verdict. Static checks can miss malicious behavior and produce false positives. OSV matches are advisory signals and do not establish exploitability. Scorecard results are third-party heuristics and may be missing, stale, or incomplete. The app does not execute code, scan binaries, sandbox builds, verify provenance, inspect full git history, resolve every dependency ecosystem, or fetch GitHub CodeQL/secret-scanning alerts. GitHub alert visibility depends on features, permissions, and repository settings; a missing alert is not a clean bill of health. Private repositories are not analyzed. Public GitHub API limits apply. The simple in-memory per-IP limit is not a production abuse-control system. Add durable rate limiting, observability, a supported deployment architecture, privacy/retention policy, external security review, and incident response before opening it to unrestricted traffic.

An experimental TF-IDF/logistic-regression repository classifier is trained on a labeled Python/JavaScript package benchmark and appears as a separate, explicitly limited scan signal. Its held-out metrics and reproducible training steps are documented in [MODEL_TRAINING.md](MODEL_TRAINING.md). It does not make malware verdicts, and no model claim extends beyond its evaluated corpus.

Reports stay in the browser's local storage and are not synced across devices. Authentication does not currently protect scans or reports. Billing and trial enrollment are not connected. The current prices are placeholders and must not be advertised as active plans.

## Deploy a preview

The included Dockerfile runs the Python standard-library server. For a container platform that provides `$PORT`, deploy from this folder; the container binds to `0.0.0.0`. Configure HTTPS and a persistent/production-grade proxy and rate limiter before public launch. Set Supabase's production redirect allow-list, update `auth-config.js`, and change `API_BASE` plus extension host permissions in `/extension` before publishing the extension.

## Scanner harness

Run the offline static-rule benchmark and unit checks with `python3 benchmarks/run_scanner_benchmark.py --strict` and `python3 -m unittest discover -s tests -v`. The benchmark uses inert fixtures and does not download or execute packages.

## Browser extension

Load the `extension` folder as an unpacked extension at `chrome://extensions` (Developer mode). Run the TrustPull server before using Analyze. It requests only `activeTab` and `sidePanel`; private GitHub access and page content scraping are not used. Edge supports the Chromium package. Firefox and Safari require separate packaging and testing.

## Brand

TrustPull is a working name. Check trademarks, domain availability, and extension-store naming before investing in a global launch.
