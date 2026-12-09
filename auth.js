let authClient;
let authMode = "login";
let phoneChallenge = false;
let config = window.TRUSTPULL_AUTH_CONFIG || {};
const statusBox = () => document.querySelector("#auth-status");
function status(message, bad = false) {
  const el = statusBox();
  if (el) { el.textContent = message; el.classList.toggle("error", bad); }
}
function configured() { return Boolean(config.supabaseUrl && config.supabaseAnonKey); }
async function loadRuntimeConfig() {
  if (configured()) return;
  try {
    const response = await fetch("/api/config", { cache: "no-store" });
    if (!response.ok) return;
    config = { ...config, ...await response.json() };
    window.TRUSTPULL_AUTH_CONFIG = config;
  } catch { /* The sign-in UI will explain if configuration is unavailable. */ }
}
function setMode(mode) {
  authMode = mode === "signup" ? "signup" : "login";
  document.querySelectorAll("[data-auth-mode]").forEach((button) => button.classList.toggle("active", button.dataset.authMode === authMode));
  const submit = document.querySelector("#email-auth-submit");
  if (submit) submit.textContent = authMode === "signup" ? "Create account" : "Log in";
  const password = document.querySelector("#auth-password");
  if (password) password.autocomplete = authMode === "signup" ? "new-password" : "current-password";
}
async function client() {
  await loadRuntimeConfig();
  if (!configured()) throw new Error("Authentication is not configured yet. Follow AUTH_SETUP.md to connect Supabase and enable the providers.");
  if (!authClient) {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
    authClient = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    authClient.auth.onAuthStateChange((_event, session) => {
      const button = document.querySelector('[data-action="sign-in"], [data-action="sign-out"]');
      if (button) {
        button.dataset.action = session?.user ? "sign-out" : "sign-in";
        button.innerHTML = session?.user ? "Sign out <span aria-hidden=\"true\">✓</span>" : "Sign in <span aria-hidden=\"true\">↗</span>";
      }
      if (session?.user) {
        const modal = document.querySelector("#modal");
        modal?.classList.remove("open");
        modal?.setAttribute("aria-hidden", "true");
      }
    });
  }
  return authClient;
}
async function safe(action) {
  try { await action(await client()); }
  catch (error) { status(error?.message || "Sign-in failed. Please try again.", true); }
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-auth-action]");
  if (!button) return;
  const action = button.dataset.authAction;
  if (action === "toggle-mode") {
    setMode(authMode === "login" ? "signup" : "login");
    return;
  }
  if (action === "google" || action === "apple") {
    status(`Connecting to ${action === "google" ? "Google" : "Apple"}…`);
    safe(async (sb) => {
      const { error } = await sb.auth.signInWithOAuth({ provider: action, options: { redirectTo: window.location.origin + window.location.pathname } });
      if (error) throw error;
    });
  }
  if (action === "phone-verify") {
    const phone = document.querySelector("#auth-phone").value.trim();
    const token = document.querySelector("#auth-phone-code").value.trim();
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || !token) return status("Use a valid international number and enter the SMS code.", true);
    safe(async (sb) => { const { error } = await sb.auth.verifyOtp({ phone, token, type: "sms" }); if (error) throw error; status("Phone verified. You're signed in."); });
  }
});

document.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-auth-mode]");
  if (tab) setMode(tab.dataset.authMode);
});

document.querySelector("#email-auth-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const email = document.querySelector("#auth-email").value.trim();
  const password = document.querySelector("#auth-password").value;
  status(authMode === "signup" ? "Creating your account…" : "Signing in…");
  safe(async (sb) => {
    const result = authMode === "signup"
      ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + window.location.pathname } })
      : await sb.auth.signInWithPassword({ email, password });
    if (result.error) throw result.error;
    status(authMode === "signup" && !result.data.session ? "Account created. Check your email to confirm the address, then sign in." : "You're signed in.");
  });
});

document.querySelector("#phone-auth-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const phone = document.querySelector("#auth-phone").value.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return status("Enter a valid number in international format, such as +14155550123.", true);
  status("Sending a verification code…");
  safe(async (sb) => {
    const { error } = await sb.auth.signInWithOtp({ phone });
    if (error) throw error;
    phoneChallenge = true;
    document.querySelector("#phone-code-row").hidden = false;
    document.querySelector("#auth-phone-code").focus();
    status("Code sent. Enter the SMS code to finish signing in.");
  });
});

window.trustPullAuth = { isConfigured: configured, setMode };
window.trustPullAuth.signOut = async () => safe(async (sb) => {
  const { error } = await sb.auth.signOut();
  if (error) throw error;
  status("You have signed out.");
});
loadRuntimeConfig().then(() => {
  if (!configured()) status("Authentication setup required. Add Supabase project details and configure Google, Apple, email, and SMS providers; see AUTH_SETUP.md.");
  else status("Authentication is ready. Choose a sign-in method.");
});
