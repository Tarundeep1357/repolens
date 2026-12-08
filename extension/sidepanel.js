const API_BASE = "http://127.0.0.1:4173"; // Set this to the deployed TrustPull API before publishing.
const repoInput = document.querySelector("#repo");
const statusEl = document.querySelector("#status");
const resultEl = document.querySelector("#result");
function escapeHtml(text){return String(text??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]))}
chrome.tabs.query({active:true,lastFocusedWindow:true},tabs=>{
  const url=tabs?.[0]?.url||"";
  if(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/.test(url))repoInput.value=url.split(/[?#]/)[0].replace(/\/$/,"");
});
document.querySelector("#scan").addEventListener("click",async()=>{
  const url=repoInput.value.trim();
  if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(url)){statusEl.textContent="Enter a public GitHub repository URL.";statusEl.className="error";return}
  statusEl.textContent="Inspecting public repository files…";statusEl.className="";resultEl.hidden=true;
  try{
    const response=await fetch(`${API_BASE}/api/scan`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"Scan failed.");
    statusEl.textContent=`${data.verdict} · ${data.findings.length} signal(s) · ${data.files_inspected} files inspected`;
    resultEl.innerHTML=`<h2>${escapeHtml(data.repository.full_name)}</h2>${data.findings.map(item=>`<article class="${item.severity}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.path)} · ${escapeHtml(item.severity.toUpperCase())}</span><p>${escapeHtml(item.detail)}</p></article>`).join("")}<p class="muted">Static analysis only; this is not a malware verdict or a safety guarantee.</p>`;resultEl.hidden=false;
  }catch(error){statusEl.textContent=error.message||"Could not reach TrustPull. Start its local server or update API_BASE.";statusEl.className="error"}
});
