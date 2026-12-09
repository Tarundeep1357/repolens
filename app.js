const page = document.querySelector('#page');
const modal = document.querySelector('#modal');
const toastEl = document.querySelector('.toast');
let toastTimer;
let scanTimer;
let currentRoute = 'home';
let scanSource = 'https://github.com/velora/fast-file-converter';
let liveReport = null;
let reportSnapshot = false;
const HISTORY_KEY = 'trustpull.scanHistory.v1';
const LEGACY_HISTORY_KEY = 'repolens.scanHistory.v1';
const logo = `<span class="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 33 8v10c0 8-5 14-13 19C12 32 7 26 7 18V8l13-5Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="m14 20 4 4 8-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

function escapeHTML(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }
function getHistory() { try { const saved=localStorage.getItem(HISTORY_KEY);const legacy=saved===null?localStorage.getItem(LEGACY_HISTORY_KEY):null;const data=JSON.parse(saved??legacy??'[]');if(legacy!==null&&Array.isArray(data))localStorage.setItem(HISTORY_KEY,JSON.stringify(data));return Array.isArray(data)?data:[] } catch { return [] } }
function saveReport(report) { const history=getHistory().filter(item=>item.repository?.full_name!==report.repository?.full_name);history.unshift(report);localStorage.setItem(HISTORY_KEY,JSON.stringify(history.slice(0,30))); }

function buildReportView(report, snapshot = false) {
 const repo=report.repository||{};const findings=report.findings||[];const fit=report.fit||{};
 const evidenceUrl=item=>{const sha=report.layers?.commit_sha;const full=repo.full_name;if(!sha||!full||!item.path||['repository root','inspected files','GitHub repository metadata','dependency analysis','OpenSSF Scorecard published result','Repository-level ML model','repository file index'].includes(item.path))return '';const line=item.evidence?.match(/\bline\s+(\d+)\b/i)?.[1];return `https://github.com/${full.split('/').map(encodeURIComponent).join('/')}/blob/${encodeURIComponent(sha)}/${String(item.path).split('/').map(encodeURIComponent).join('/')}${line?`#L${line}`:''}`;};
 const severityClass=s=>s==='high'?'high':s==='info'?'info':'';const label=s=>s==='high'?'HIGH ATTENTION':s==='info'?'INFO':'REVIEW';
 const findingCounts={high:findings.filter(x=>x.severity==='high').length,review:findings.filter(x=>x.severity==='review').length,info:findings.filter(x=>x.severity==='info').length};const findingCards=findings.map(item=>{const searchText=[item.title,item.detail,item.path,item.evidence].join(' ').toLowerCase();return `<article class="finding-card" data-finding-card data-severity="${escapeHTML(item.severity)}" data-search="${escapeHTML(searchText)}"><div class="finding-head"><i class="severity ${severityClass(item.severity)}"></i><strong>${escapeHTML(item.title)}</strong><span class="severity-label ${item.severity==='high'?'high-text':item.severity==='info'?'info-text':''}">${label(item.severity)}</span></div><p class="finding-desc">${escapeHTML(item.detail)}</p><div class="evidence-code">${escapeHTML(item.path)}${item.evidence?`<br/>${escapeHTML(item.evidence)}`:''}${evidenceUrl(item)?`<br/><a href="${escapeHTML(evidenceUrl(item))}" target="_blank" rel="noopener noreferrer">View at analyzed commit ↗</a>`:''}</div><details class="finding-inspection"><summary>Investigation checklist</summary><ul><li>Open the cited file at the analyzed commit and inspect nearby lines.</li><li>Trace where the value or command comes from and whether it can be controlled by untrusted input.</li><li>Compare the behavior with the project's documented purpose before deciding whether it is expected.</li></ul></details></article>`}).join('');
 const freshness=fit.maintenance==='archived'?'Archived':fit.maintenance==null?'Not rated':fit.maintenance==='recent'?'Pushed within 90 days':fit.maintenance==='within_year'?'Pushed within a year':fit.maintenance==='within_two_years'?'Pushed within two years':'Last push was over two years ago';const stackStatuses=Array.isArray(fit.stack_match)&&fit.stack_match.length?fit.stack_match.map(item=>`${escapeHTML(item.stack)}: ${item.status==='primary_language_matches'?'primary language matches':item.status==='source_files_found'?`${item.files_found} source files found`:item.status==='no_matching_source_seen'?'no matching source seen':'unknown'}`).join(' · '):'Not specified';const layers=report.layers||{};const coverageText=`${report.files_inspected||0} files inspected of ${layers.candidate_files??report.files_inspected??0} eligible · ${((layers.bytes_inspected||0)/1048576).toFixed(2)} MB${layers.coverage_limited?' · coverage incomplete':''}${layers.file_read_failures?` · ${layers.file_read_failures} file read failures`:''}${layers.commit_sha?` · commit ${String(layers.commit_sha).slice(0,12)}`:''}`;const osvStatus=['complete','limited'].includes(layers.osv_advisories)?`${layers.matched_advisories||0} matches across ${layers.exact_dependency_versions_checked||0} pinned versions${layers.osv_advisories==='limited'?' · result cap reached':''}`:layers.osv_advisories==='unavailable'?'Unavailable — no advisory result claimed':'No supported pinned dependency lockfile found';const sc=layers.scorecard||{};const ml=layers.ml_model||{};const mlStatus=ml.status==='experimental_scored'?`${(Number(ml.score||0)*100).toFixed(1)}% experimental score · ${ml.files_scored||0} supported files · threshold ${(Number(ml.threshold||0.5)*100).toFixed(0)}%`:ml.status==='unsupported_language_or_no_code'?'No supported Python/JavaScript source found':ml.status==='model_error'?'Model unavailable because the artifact could not be loaded':'Unavailable · model artifact not deployed';const scorecardStatus=sc.status==='published'?`${sc.score===-1?'inconclusive':`${sc.score??'inconclusive'}/10`} · ${sc.date||'date unknown'} · ${sc.checks?.length||0} checks shown`:sc.status==='not_published'?'No published result found':sc.status==='unavailable'?'Unavailable · no result claimed':sc.status==='not_applicable'?'Not applicable to ZIP uploads':'Invalid or unsupported response';const layerMarkup=`<div class="layer-row"><b>Repository metadata and file review</b><span>${escapeHTML(coverageText)}</span></div><div class="layer-row"><b>Static secret, script, workflow, and code-pattern checks</b><span>Ran · signals require human review</span></div><div class="layer-row"><b>OSV exact-version advisories</b><span>${escapeHTML(osvStatus)}</span></div><div class="layer-row"><b>OpenSSF Scorecard published supply-chain result</b><span>${escapeHTML(scorecardStatus)}</span></div><div class="layer-row"><b>GitHub security alerts</b><span>Not queried · availability and visibility vary by feature and repository access</span></div><div class="layer-row"><b>Experimental Python / JavaScript model</b><span>${escapeHTML(mlStatus)}</span></div><div class="layer-row"><b>Malware sandbox</b><span>Not used · repository code was not executed</span></div>`;
 return `<div class="page-wrap"><div class="report-top"><div><div class="page-kicker">${snapshot ? 'REAL SCAN SNAPSHOT · 09 DEC 2026' : 'PUBLIC REPOSITORY REVIEW'}</div><h1 class="page-title">${escapeHTML(repo.full_name||'Repository report')}</h1><p class="report-id">${escapeHTML(repo.description||'No repository description')} · ${escapeHTML(repo.language||'Unknown language')} · ${escapeHTML(repo.license||'No license detected')}</p></div><div class="report-actions"><button class="button button-outline" data-route="home">← New review</button><button class="button button-outline" data-action="print-report">Print / Save PDF</button><button class="button button-dark" data-action="download-report">Download JSON</button></div></div><div class="demo-callout">${snapshot ? `Stored scan snapshot from commit ${escapeHTML(String(layers.commit_sha||'').slice(0,12))}; the repository may have changed since 9 Dec 2026. Re-scan for current results. ` : ''}Static analysis only: no repository code was executed. Findings are signals to investigate, not a malware verdict or a guarantee that the project is safe.</div><div class="report-live-meta"><span class="chip">★ ${Number(repo.stars||0).toLocaleString()} stars</span><span class="chip">⑂ ${Number(repo.forks||0).toLocaleString()} forks</span><span class="chip">${report.files_inspected||0} text files inspected</span><span class="chip">Scanned · ${escapeHTML(new Date(report.scanned_at).toLocaleString())}</span></div>${layers.commit_sha?`<div class="report-live-meta"><span class="chip">Analyzed commit · ${escapeHTML(layers.commit_sha)}</span></div>`:''}<div class="report-grid"><div><section class="content-card risk-card"><div class="risk-card-top"><div class="signal-count"><strong>${(report.counts?.high||0)+(report.counts?.review||0)}</strong><span>review signals</span></div><div class="risk-heading"><h2>${escapeHTML(report.verdict||'Review signals')}</h2><p>${findings.length} findings · ${report.counts?.high||0} high attention · ${report.counts?.review||0} review</p></div></div><div class="risk-disclaimer">A low finding count does not mean a repository is safe. Always inspect code and dependencies before installing, building, or running them.</div><div class="report-stat-grid"><div class="report-stat"><strong>${findings.length}</strong><span>Findings</span></div><div class="report-stat"><strong>${report.files_inspected||0}</strong><span>Files inspected</span></div><div class="report-stat"><strong>${repo.open_issues||0}</strong><span>Open issues</span></div></div></section><section class="content-card report-card" style="margin-top:14px"><div class="findings-heading"><h3>Evidence to review</h3><span class="finding-total">${findings.length} signals</span></div><div class="findings-toolbar"><input id="findings-search" type="search" aria-label="Search findings" placeholder="Search title, file, or evidence"><div class="finding-filters" role="group" aria-label="Filter findings"><button type="button" class="active" aria-pressed="true" data-finding-filter="all">All ${findings.length}</button><button type="button" aria-pressed="false" data-finding-filter="high">High ${findingCounts.high}</button><button type="button" aria-pressed="false" data-finding-filter="review">Review ${findingCounts.review}</button><button type="button" aria-pressed="false" data-finding-filter="info">Info ${findingCounts.info}</button></div></div><p id="findings-result-count" class="findings-result-count">Showing ${findings.length} of ${findings.length} findings</p><div id="findings-list">${findingCards}</div><p id="findings-empty-state" class="findings-empty-state" hidden>No findings match these filters. Try another word or severity.</p></section><section class="content-card report-card" style="margin-top:14px"><h3>Security layers and coverage</h3><div class="security-layers">${layerMarkup}</div><p class="finding-desc">${(report.checks||[]).map(escapeHTML).join(' · ')}</p><div class="fit-tip">${(report.limitations||[]).map(escapeHTML).join(' ')}</div></section></div><div><section class="content-card fit-score-card"><div class="fit-score-top"><strong>Project-fit signals</strong><span class="fit-score">Evidence only</span></div><p class="report-id">${escapeHTML(fit.goal||'No project goal provided')} · your stack: ${escapeHTML(fit.stack||'Not specified')}</p><div class="fit-factor"><div class="fit-factor-head"><span>Goal words found in README/description</span><b>${fit.purpose_match==null?'Add a goal':`${fit.purpose_match}% overlap`}</b></div><div class="bar green"><i style="width:${fit.purpose_match??0}%"></i></div></div><div class="fit-factor"><div class="fit-factor-head"><span>Requested stack evidence</span><b>${stackStatuses} · repository primary language: ${escapeHTML(repo.language||'unknown')}</b></div></div><div class="fit-factor"><div class="fit-factor-head"><span>Maintenance signal</span><b>${freshness}</b></div></div><div class="fit-tip">${(fit.evidence||[]).map(escapeHTML).join(' ')} ${escapeHTML(fit.scoring_method||'')} There is no combined score: word overlap is not semantic understanding, and stack/maintenance clues do not show whether this dependency is necessary.</div></section><section class="content-card report-card" style="margin-top:14px"><h3>Repository links</h3><p class="finding-desc">Default branch: ${escapeHTML(repo.default_branch||'unknown')}<br/>Last push: ${escapeHTML(repo.pushed_at||'unknown')}</p><a class="button button-outline" style="width:100%;margin-top:10px" href="${escapeHTML(repo.url||'#')}" target="_blank" rel="noopener noreferrer">Open on GitHub ↗</a></section></div></div></div>`;
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

function downloadReport() {
  if (!liveReport) return showToast('Run a repository scan before exporting a report.');
  const filename=(liveReport.repository?.full_name||'trustpull-report').toLowerCase().replace(/[^a-z0-9._-]+/g,'-');
  const data={product:'TrustPull',format_version:1,exported_at:new Date().toISOString(),notice:'Static analysis signals only. This report is not a malware verdict or safety guarantee.',report:liveReport};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`${filename}-trustpull-report.json`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  showToast('Report downloaded as JSON.');
}

function homeView() {
  return `<section class="hero" id="top"><div class="hero-copy"><div class="eyebrow"><i class="eyebrow-dot"></i> YOUR PRE-INSTALL SANITY CHECK</div><h1>Know what you're<br/>bringing into <em>your project.</em></h1><p>Get a clearer picture of a GitHub repository before you install, build, or run it. Understand the risks, the fit, and the things worth a closer look.</p><form class="scan-card" id="scan-form"><label class="visually-hidden" for="repo-url">GitHub repository URL</label><input id="repo-url" type="url" value="" placeholder="Paste a public GitHub repository URL" autocomplete="url" required/><div class="stack-picker"><button type="button" class="stack-picker-toggle" data-stack-toggle aria-expanded="false"><span id="stack-picker-label">Choose your stack (optional)</span><span aria-hidden="true">⌄</span></button><div class="stack-picker-menu" id="project-stack-options" hidden>${['Python','JavaScript','TypeScript','Java','Go','Rust','C#','PHP'].map(name=>`<label><input type="checkbox" value="${name}"/><span>${name}</span></label>`).join('')}</div></div><button class="button button-dark" type="submit">Check this repo <span>→</span></button><input id="project-goal" class="scan-goal" maxlength="180" placeholder="What are you building? (optional)" aria-label="What are you building?"/></form><input class="visually-hidden" type="file" id="zip-input" accept=".zip,application/zip"/><div class="input-alternatives"><button type="button" id="zip-upload-open" class="alt-action">⇧ <span>Upload ZIP</span></button><span class="alt-divider">or</span><button type="button" class="alt-action" data-action="connect-github">◉ <span>Connect GitHub</span></button><span id="upload-name" class="upload-name"></span></div><div class="scan-meta"><span>✦</span> Demo preview · no code is scanned or uploaded here</div><div class="trust-row"><span><b class="trust-icon">◉</b> Evidence-led findings</span><span><b class="trust-icon">⌁</b> Clear, plain-English guidance</span></div><div id="scan-progress-slot"></div></div><div class="hero-visual"><div class="visual-glow"></div><span class="demo-label"><i></i> REAL SCAN SNAPSHOT · 09 DEC 2026</span><div class="snapshot-window"><div class="snapshot-toolbar"><span class="snapshot-dots"><i></i><i></i><i></i></span><span>github.com/pallets/flask</span><code>commit 49943b5</code></div><div class="snapshot-content"><div class="snapshot-repo-head"><div><span class="snapshot-kicker">PUBLIC REPOSITORY REVIEW</span><h2>pallets / flask</h2><p>Python micro framework · BSD-3-Clause</p></div><a href="https://github.com/pallets/flask/commit/49943b5a94413a530761350f04e896f76e8d620e" target="_blank" rel="noopener noreferrer">Source commit ↗</a></div><div class="snapshot-verdict"><span class="snapshot-status-dot"></span><div><b>Investigate before installing</b><small>106 files inspected · 27 signals found</small></div><span class="snapshot-note">Real scanner output</span></div><div class="snapshot-metrics"><div><b>2</b><span>high attention</span></div><div><b>20</b><span>OSV advisory matches · cap reached</span></div><div><b>7.1 / 10</b><span>published Scorecard · 30 Nov 2026</span></div></div><div class="snapshot-findings"><article><span class="snapshot-severity high">HIGH</span><div><b>Known dependency advisory</b><small>certifi 2026.7.22 · GHSA-6q48-6c7w-9gw2</small></div><span class="snapshot-path">uv.lock</span></article><article><span class="snapshot-severity high">HIGH</span><div><b>Known dependency advisory</b><small>cryptography 49.0.0 · GHSA-g6cj-pr64-35w5</small></div><span class="snapshot-path">uv.lock</span></article></div><button class="button button-light snapshot-open" data-action="show-real-demo">Open full scan report →</button><p class="snapshot-footnote">Snapshot captured from commit 49943b5 on 9 Dec 2026. Findings are review signals, not a malware verdict.</p></div></div></div></section>
    <section class="section section-soft" id="how"><div class="section-inner"><div class="section-heading"><div class="eyebrow">A LITTLE MORE CONTEXT. A LOT LESS GUESSWORK.</div><h2>More than a green checkmark.</h2><p>A repository can look useful and still deserve a closer look. TrustPull is designed to show the evidence and help you decide what to do next.</p></div><div class="feature-grid"><article class="feature-card"><div class="feature-icon">⌕</div><h3>Understand the risk signals</h3><p>See findings tied to specific workflow files, install scripts, credential-like strings, and maintenance metadata. Review the evidence instead of trusting a mystery score.</p></article><article class="feature-card"><div class="feature-icon">⌁</div><h3>Check the project fit</h3><p>Tell us what you are building and your tech stack. See compatibility, maintenance signals, and possible overlap before adding another dependency.</p></article><article class="feature-card"><div class="feature-icon">◉</div><h3>Open the report on GitHub</h3><p>Use the browser extension to review a public repository beside the GitHub page, without losing your place.</p></article></div></div></section>
    <section class="section"><div class="section-inner"><div class="section-heading"><div class="eyebrow">HOW IT WORKS</div><h2>A useful second opinion in three steps.</h2><p>Built for the moment before you trust a repository with your machine or your project.</p></div><div class="steps-grid"><div class="step"><h3>Choose a repository</h3><p>Paste a public GitHub link, upload a ZIP, or open the repo in GitHub and use the extension.</p></div><div class="step"><h3>Review the evidence</h3><p>See the files and project signals that deserve attention, with plain-language explanations.</p></div><div class="step"><h3>Decide with context</h3><p>Compare the repo with your project goal and stack before installing, building, or running it.</p></div></div></div></section>
    <section class="section" id="fit"><div class="section-inner"><div class="fit-preview"><div class="fit-copy"><div class="eyebrow">PROJECT FIT · SAMPLE</div><h2>Is this the right tool<br/>for what you're building?</h2><p>A risk report is only half the answer. TrustPull can compare a repository with your use case and stack, so a technically clean project does not automatically become a needless dependency.</p><div class="fit-chips"><span class="chip">Stack compatibility</span><span class="chip">Maintenance signals</span><span class="chip">Feature overlap</span></div></div><div class="fit-card"><div class="fit-card-head"><strong>Project context preview</strong><span class="match-badge">Signals only</span></div><div class="fit-line"><span>Goal words in README/description</span><b>Example overlap</b></div><div class="bar green"><i style="width:62%"></i></div><div class="fit-line"><span>Requested stack evidence</span><b>Source files found</b></div><div class="fit-line"><span>Last push</span><b>Activity clue</b></div><div class="soft-warning">Illustrative only. These separate clues do not prove semantic relevance, project necessity, or safety.</div></div></div></div></section>
    <section class="section"><div class="section-inner"><div class="cta-band"><div><h2>Take a closer look before you run it.</h2><p>Try the sample report or preview the extension in your browser workflow.</p></div><button class="button" data-action="show-real-demo">Explore the sample report <span>→</span></button></div></div></section>`;
}

function dashboardView() {
  return `<div class="page-wrap"><div class="page-header-row"><div><div class="page-kicker">${logo} WORKSPACE PREVIEW</div><h1 class="page-title">Your repository desk.</h1><p class="page-subtitle">A calm place to review recent scans and keep the repos you care about in view. All entries below are sample data.</p></div><button class="button button-dark" data-route="home">＋ New scan</button></div><div class="demo-callout">Demo workspace · the scan history and findings below are illustrative and are not connected to GitHub.</div><div class="dashboard-grid" style="margin-top:18px"><section class="content-card dash-main"><div class="card-head"><h3>Recent repository reviews</h3><a href="#" class="tiny-link" data-action="show-real-demo">View real scan report →</a></div><div class="repo-scan-row"><span class="repo-glyph">⌘</span><div class="repo-row-copy"><strong>velora / fast-file-converter</strong><small>Sample scan · Public repository · reviewed just now</small></div><span class="status-pill">Review advised</span></div><div class="repo-scan-row"><span class="repo-glyph">⌘</span><div class="repo-row-copy"><strong>studiofern / image-kit</strong><small>Sample scan · Public repository · yesterday</small></div><span class="status-pill status-low">Few signals</span></div><div class="repo-scan-row"><span class="repo-glyph">⌘</span><div class="repo-row-copy"><strong>northstar / csv-toolbox</strong><small>Sample scan · Public repository · 3 days ago</small></div><span class="status-pill">Review advised</span></div></section><aside class="content-card dash-side"><div class="card-head"><h3>Your plan</h3><span class="chip">Preview</span></div><div class="limit-number">Free</div><div class="limit-sub">No trial account is active</div><div class="plan-label"><span>Account status</span><b>Free preview</b></div><div class="dash-note">Sign in or create an account to start. Paid plans and account-linked reports are not active yet.</div><button class="button button-outline" style="width:100%;margin-top:14px" data-route="pricing">Compare plans</button></aside></div><div class="content-card" style="margin-top:18px;padding:20px"><div class="card-head"><h3>Quick start</h3><span class="tiny-link">Three ways to review a repo</span></div><div class="feature-grid"><article class="feature-card"><div class="feature-icon">↗</div><h3>Paste a GitHub URL</h3><p>Start from a public repository link.</p><button class="tiny-link" data-route="home" style="border:0;background:none;padding:0;margin-top:12px;cursor:pointer">Open scanner →</button></article><article class="feature-card"><div class="feature-icon">⇧</div><h3>Upload a ZIP</h3><p>Preview the upload flow for a local project archive.</p><button class="tiny-link" data-route="home" style="border:0;background:none;padding:0;margin-top:12px;cursor:pointer">See upload option →</button></article><article class="feature-card"><div class="feature-icon">◉</div><h3>Use the extension</h3><p>Open the mock report beside a GitHub page.</p><button class="tiny-link" data-route="extension" style="border:0;background:none;padding:0;margin-top:12px;cursor:pointer">Preview extension →</button></article></div></div></div>`;
}

function extensionView() {
 return `<div class="page-wrap"><div class="extension-layout"><div class="extension-copy"><div class="page-kicker">${logo} TRUSTPULL FOR YOUR BROWSER</div><h1 class="page-title">Stay on GitHub.<br/>See the signals.</h1><p class="page-subtitle">Open the TrustPull panel from a repository page to review a sample risk report and project-fit context without switching tabs.</p><div class="browser-list"><span class="browser-chip">◉ Chrome</span><span class="browser-chip">◉ Edge</span><span class="browser-chip">◉ Firefox</span><span class="browser-chip">◉ Safari</span></div><button class="button button-dark" data-action="show-real-demo">Explore the panel demo <span>→</span></button><p class="compat-note"><b>Browser UI varies:</b> Chrome and Edge use a side panel, Firefox uses its native sidebar, and Safari uses a toolbar pop-up. The standalone Chromium extension prototype connects to this API; set its deployed API origin before publishing.</p><div class="demo-callout" style="margin-top:13px">Extension UI preview · no browser permissions are requested and no scan runs.</div></div><div class="browser-preview"><div class="mock-browser-bar"><i class="window-dot"></i><i class="window-dot"></i><i class="window-dot"></i><div class="mock-address">github.com/velora/fast-file-converter</div></div><div class="mock-github"><div class="mock-gh-page"><div class="gh-topline">GitHub　　Product　Solutions　Open Source　Search</div><div class="gh-breadcrumb">⌂ &nbsp;<b>velora</b> / fast-file-converter <span class="chip">Public</span></div><div class="gh-page-title">velora / fast-file-converter</div><div class="gh-page-text">A tiny utility to convert files from the command line.<br/>Built with Node.js · Updated 3 weeks ago</div><div class="mock-code">📁 src<br/>📄 package.json<br/>⚙️ .github/workflows<br/>📝 README.md<br/>📄 LICENSE</div></div><aside class="mock-panel"><div class="ext-brand">${logo}<span>TrustPull</span></div><div class="mock-repo-label">SAMPLE REPORT · velora/fast-file-converter</div><div class="mock-risk-box"><strong>Review before running</strong><span>Two signals need a closer look. This is a sample, not a real scan.</span></div><div class="mock-result-line"><i>●</i><span>Install script makes an external request</span></div><div class="mock-result-line"><i>●</i><span>Workflow permissions could be narrowed</span></div><div class="mock-result-line"><i>✓</i><span>No known exposed secrets in sample</span></div><button class="button button-light mock-run" data-action="show-real-demo">Open full report →</button></aside></div></div></div><section class="content-card" style="margin-top:26px;padding:20px"><div class="card-head"><h3>What the panel will show</h3><span class="chip">Design preview</span></div><div class="feature-grid"><article class="feature-card"><div class="feature-icon">◎</div><h3>Repository context</h3><p>Confirm which repository and commit the report refers to.</p></article><article class="feature-card"><div class="feature-icon">⌕</div><h3>Top risk signals</h3><p>See the most relevant findings and jump to the full evidence view.</p></article><article class="feature-card"><div class="feature-icon">⌁</div><h3>Project fit</h3><p>Compare the candidate repo with the goal and stack you provide.</p></article></div></section></div>`;
}

function pricingView() {
 return `<div class="page-wrap"><div class="section-heading"><div class="eyebrow">SIMPLE PLANS · PREVIEW</div><h1 class="page-title">Start free. Upgrade when you need more.</h1><p class="page-subtitle">Free repository checks are available in this preview. Paid plans and trial enrollment are not active until billing is configured.</p><div class="price-toggle"><button class="active" data-action="currency" data-currency="USD">USD</button><button data-action="currency" data-currency="INR">INR</button></div></div><div class="pricing-grid"><article class="content-card price-card"><h3 class="price-name">Free</h3><p class="price-desc">For a few checks as you build</p><div class="price-amount" data-usd="$0" data-inr="₹0">$0 <small>/ forever</small></div><p class="price-trial">No card required</p><button class="button button-outline" data-action="sign-in">Get started</button><ul class="price-list"><li>Limited public repo reviews</li><li>Clear sample risk explanations</li><li>Basic project-fit overview</li><li>Browser extension preview</li></ul></article><article class="content-card price-card featured"><span class="popular">PAID PLAN · COMING SOON</span><h3 class="price-name">Pro</h3><p class="price-desc">For developers who use GitHub every day</p><div class="price-amount" data-usd="$8" data-inr="₹499">$8 <small>/ month*</small></div><p class="price-trial">Sign up or sign in. Paid access is not enabled yet.</p><button class="button button-dark" data-action="create-account">Create account <span>→</span></button><ul class="price-list"><li>More repository checks</li><li>ZIP uploads and batch reviews</li><li>Saved reports and history</li><li>Project-fit comparisons</li><li>Full extension experience</li></ul></article><article class="content-card price-card"><h3 class="price-name">Team</h3><p class="price-desc">For small teams reviewing dependencies</p><div class="price-amount" data-usd="$29" data-inr="₹1,999">$29 <small>/ month*</small></div><p class="price-trial">Team plan preview · contact sales flow not connected</p><button class="button button-outline" data-action="contact">Join team-plan interest list</button><ul class="price-list"><li>Shared team review space</li><li>Read-only GitHub connection</li><li>Private repo local-runner concept</li><li>Shared scan notes</li><li>Early access pilot</li></ul></article></div><p class="pricing-foot">*Placeholder launch pricing shown for layout review only. Billing is not connected. Auth providers require configuration.</p></div>`;
}

function reportView() {
 return `<div class="page-wrap"><div class="report-top"><div><div class="page-kicker">REPORT PREVIEW</div><h1 class="page-title">See what a real scan reports.</h1><p class="report-id">The home page demo is a stored scan of pallets/flask, captured from a public repository commit.</p></div></div><div class="content-card" style="padding:24px"><p class="finding-desc">No repository has been scanned in this browser session yet. Open the dated Flask snapshot to inspect actual findings, or return to the home page and run a live scan.</p><button class="button button-dark" data-action="show-real-demo">Open real scan snapshot →</button><button class="button button-outline" data-route="home">Scan a repository</button></div></div>`;
}

const routes = {home:homeView,dashboard:dashboardView,extension:extensionView,pricing:pricingView,report:()=>liveReport?buildReportView(liveReport,reportSnapshot):reportView()};
function render(route = 'home') {
  currentRoute = routes[route] ? route : 'home';
  page.innerHTML = routes[currentRoute]();
  if (currentRoute === 'home') {
    const note=document.querySelector('.scan-meta');if(note)note.textContent='Live check · GitHub, OSV, Scorecard · ZIP sent to TrustPull in memory; code is never run';
  }
  if (currentRoute === 'dashboard') renderSavedHistory();
  document.querySelectorAll('[data-route]').forEach(el=>el.classList.toggle('active-nav',el.dataset.route===currentRoute));
  page.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'smooth'});
}
function openModal() {modal.classList.add('open');modal.setAttribute('aria-hidden','false');setTimeout(()=>document.querySelector('#auth-email')?.focus(),50)}
function closeModal() {modal.classList.remove('open');modal.setAttribute('aria-hidden','true')}
async function sampleScan(source, goal='', stack='') {
  scanSource = source;
  const slot = document.querySelector('#scan-progress-slot');
  if (!slot) return;
  slot.innerHTML = `<div class="scan-progress"><i class="spinner"></i><span>Inspecting public repository metadata and selected text files…</span></div>`;
  const submit=document.querySelector('#scan-form button[type="submit"]');if(submit){submit.disabled=true;submit.setAttribute('aria-busy','true')}
  try {
    const response=await fetch('/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:source,goal,stack})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Scan failed. Try again.');
    liveReport=data;reportSnapshot=false;saveReport(data);render('report');
  } catch(error) {
    slot.innerHTML=`<div class="auth-status error">${escapeHTML(error.message||'Could not scan repository. Ensure the TrustPull server is running.')}</div>`;
    if(submit){submit.disabled=false;submit.removeAttribute('aria-busy')}
  }
}

function selectedStacks() {
  return [...document.querySelectorAll('#project-stack-options input:checked')].map(input=>input.value);
}

function updateStackPicker() {
  const selected=selectedStacks();
  const label=document.querySelector('#stack-picker-label');
  if(label)label.textContent=selected.length?selected.join(', '):'Choose your stack (optional)';
}

async function scanZip(file) {
  const slot=document.querySelector('#scan-progress-slot');
  if(slot)slot.innerHTML=`<div class="scan-progress"><i class="spinner"></i><span>Inspecting selected ZIP in memory… archive files are never executed.</span></div>`;
  const form=new FormData();form.append('file',file);form.append('goal',document.querySelector('#project-goal')?.value||'');form.append('stack',selectedStacks().join(', '));
  try {
    const response=await fetch('/api/scan-zip',{method:'POST',body:form});const data=await response.json();
    if(!response.ok)throw new Error(data.error||'ZIP review failed.');
    liveReport=data;reportSnapshot=false;saveReport(data);render('report');
  } catch(error) { if(slot)slot.innerHTML=`<div class="auth-status error">${escapeHTML(error.message||'Could not inspect this ZIP.')}</div>`; }
}

async function showDemoReport() {
  try {
    const response=await fetch('/demo/pallets-flask-snapshot.json',{cache:'force-cache'});
    if(!response.ok)throw new Error('The saved scan snapshot could not be loaded.');
    liveReport=await response.json();reportSnapshot=true;render('report');
  } catch(error) { showToast(error.message||'Could not open the real scan snapshot.'); }
}

function renderSavedHistory() {
 const root=document.querySelector('.dash-main');if(!root)return;
 const history=getHistory();
 const content=history.length?history.map(report=>`<div class="repo-scan-row"><span class="repo-glyph">⌘</span><div class="repo-row-copy"><strong>${escapeHTML(report.repository?.full_name)}</strong><small>${new Date(report.scanned_at).toLocaleString()} · ${report.files_inspected||0} files inspected</small></div><span class="status-pill">${escapeHTML(report.verdict)}</span><button class="tiny-link" data-open-saved="${escapeHTML(report.repository?.full_name)}">Open →</button></div>`).join(''):`<div class="saved-scan-empty">Your scans will appear here after you analyze a public repository. Reports are saved only in this browser.</div>`;
 root.innerHTML=`<div class="card-head"><h3>Your repository reviews</h3><button class="tiny-link" data-route="home">＋ New scan</button></div>${content}`;
}

let activeFindingFilter = 'all';
function updateFindingFilters() {
  const cards=[...document.querySelectorAll('[data-finding-card]')];
  if(!cards.length)return;
  const query=(document.querySelector('#findings-search')?.value||'').trim().toLowerCase();
  let visible=0;
  cards.forEach(card=>{const matchesSeverity=activeFindingFilter==='all'||card.dataset.severity===activeFindingFilter;const matchesQuery=!query||card.dataset.search.includes(query);card.hidden=!(matchesSeverity&&matchesQuery);if(!card.hidden)visible++});
  const count=document.querySelector('#findings-result-count');if(count)count.textContent=`Showing ${visible} of ${cards.length} findings`;
  const empty=document.querySelector('#findings-empty-state');if(empty)empty.hidden=visible!==0;
}
document.addEventListener('input',(event)=>{if(event.target.id==='findings-search')updateFindingFilters()});
document.addEventListener('click',(event)=>{const filter=event.target.closest('[data-finding-filter]');if(!filter)return;activeFindingFilter=filter.dataset.findingFilter;document.querySelectorAll('[data-finding-filter]').forEach(button=>{const selected=button===filter;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))});updateFindingFilters()});

document.addEventListener('click', (event)=>{
  const stackToggle=event.target.closest('[data-stack-toggle]');
  if(stackToggle){const menu=document.querySelector('#project-stack-options');const open=menu?.hidden??true;if(menu)menu.hidden=!open;stackToggle.setAttribute('aria-expanded',String(open));return}
  if(!event.target.closest('.stack-picker')){const menu=document.querySelector('#project-stack-options');const toggle=document.querySelector('[data-stack-toggle]');if(menu)menu.hidden=true;if(toggle)toggle.setAttribute('aria-expanded','false')}
  const saved=event.target.closest('[data-open-saved]');
  if(saved){const found=getHistory().find(item=>item.repository?.full_name===saved.dataset.openSaved);if(found){liveReport=found;reportSnapshot=false;render('report')}return}
  const nav=event.target.closest('[data-route]');
  if(nav){event.preventDefault();render(nav.dataset.route);document.querySelector('.main-nav').classList.remove('open');document.querySelector('.menu-toggle').setAttribute('aria-expanded','false');return}
  const scroll=event.target.closest('[data-scroll]');
  if(scroll){event.preventDefault();render('home');setTimeout(()=>document.getElementById(scroll.dataset.scroll)?.scrollIntoView({behavior:'smooth'}),50);return}
  const action=event.target.closest('[data-action]');
  if(!action)return;
  event.preventDefault();
  switch(action.dataset.action){
    case 'show-report':case 'show-real-demo':showDemoReport();break;
    case 'connect-github':showToast('GitHub OAuth is optional and not configured. Paste a public repository URL to scan without granting GitHub permissions.');break;
    case 'sign-in':openModal();break;
    case 'sign-out':window.trustPullAuth?.signOut();break;
    case 'create-account':openModal();window.trustPullAuth?.setMode('signup');break;
    case 'close-modal':closeModal();break;
    case 'fake-signup':openModal();break;
    case 'contact':showToast('Team-plan interest form is a preview and does not send your details.');break;
    case 'download-report':downloadReport();break;
    case 'print-report':window.print();break;
    case 'currency':document.querySelectorAll('[data-action="currency"]').forEach(x=>x.classList.toggle('active',x===action));document.querySelectorAll('.price-amount').forEach(x=>x.innerHTML=`${x.dataset[action.dataset.currency.toLowerCase()]} <small>${x.dataset.usd==='$0'?'/ forever':'/ month*'}</small>`);break;
  }
});

document.addEventListener('submit',(event)=>{
  if(event.target.id==='scan-form'){
    event.preventDefault();
    const input=document.querySelector('#repo-url');
    const value=input.value.trim();
    if(!/^https:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(value)){input.setCustomValidity('Enter a public github.com/owner/repository URL.');input.reportValidity();input.setCustomValidity('');return}
    sampleScan(value,document.querySelector('#project-goal')?.value||'',selectedStacks());
  }
});

document.addEventListener('change',(event)=>{
  if(event.target.matches('#project-stack-options input[type="checkbox"]'))updateStackPicker();
  if(event.target.id==='zip-input'&&event.target.files?.[0]){
    const name=event.target.files[0].name;
    const file=event.target.files[0];
    if(!name.toLowerCase().endsWith('.zip')){showToast('Choose a .zip archive.');return}
    const isLocal=['localhost','127.0.0.1'].includes(location.hostname);const zipLimitMb=isLocal?8:4;if(file.size>zipLimitMb*1024*1024){showToast(`ZIP uploads are limited to ${zipLimitMb} MB in this preview.`);return}
    const label=document.querySelector('#upload-name');if(label)label.textContent=`Selected: ${name}`;
    scanZip(file);
  }
});

document.addEventListener('click',(event)=>{
  if(event.target.closest('#zip-upload-open'))document.querySelector('#zip-input')?.click();
});

document.querySelector('.menu-toggle').addEventListener('click',(event)=>{
  const nav=document.querySelector('.main-nav');const open=nav.classList.toggle('open');event.currentTarget.setAttribute('aria-expanded',String(open));
});
modal.addEventListener('click',(event)=>{if(event.target===modal)closeModal()});
document.addEventListener('keydown',(event)=>{if(event.key==='Escape')closeModal()});
function navigateHash(){const route=location.hash.replace('#','');if(route==='report'&&!liveReport){showDemoReport();return}if(routes[route])render(route)}
window.addEventListener('hashchange',navigateHash);
if(location.hash.replace('#','')==='report'&&!liveReport)showDemoReport();else render(location.hash.replace('#','')||'home');
