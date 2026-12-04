/* TEKZAH متابعة — read-only phone app (V1, 2026-11-30).
   The main PC uploads an encrypted summary to Supabase; this app downloads it, decrypts it ON the phone (AES-256-GCM, key from the QR code)
   and keeps the last copy (still encrypted) so everything works without internet. */
"use strict";
const SB_URL = "https://xjtytnrfhjvmreioaiml.supabase.co";
const SB_KEY = "sb_publishable_6rAYYRPVIONW3t9lH0ZYRw_JtuyIasj";
const VERSION = "1.4.1";
const LS = { cfg: "tz.cfg", data: "tz.data", at: "tz.at", got: "tz.got", pin: "tz.pin", theme: "tz.theme", ui: "tz.ui", push: "tz.push", dev: "tz.dev", profs: "tz.profs", ptypes: "tz.ptypes" };
/* ---- several companies on one phone (owner 2026-12-02): the active company's keys live in the normal places, the others are kept under tz.p.<box> */
const PKEYS = ["cfg", "data", "at", "got", "dev", "push", "ptypes"];
const profs = () => { try { return JSON.parse(localStorage.getItem(LS.profs) || "[]"); } catch (e) { return []; } };
function saveProf(b, n) { if (!b) return; const l = profs().filter(x => x.b !== b); l.push({ b, n: n || (profs().find(x => x.b === b) || {}).n || "" }); ls.set(LS.profs, JSON.stringify(l)); }
function stash() { const b = (S.cfg && S.cfg.b) || (dev() || {}).b; if (!b) return; const o = {}; PKEYS.forEach(k => o[k] = ls.get(LS[k])); ls.set("tz.p." + b, JSON.stringify(o)); saveProf(b, S.d && S.d.company); }
function clearActive() { PKEYS.forEach(k => ls.del(LS[k])); S.cfg = null; S.d = null; S.at = null; S.got = null; S.stack = []; S.tab = "home"; S.devSt = ""; S.devErr = ""; S.err = ""; }
async function switchTo(b) {
  if (S.cfg && S.cfg.b === b) return; stash(); clearActive(); closeSheet && closeSheet();
  let o = {}; try { o = JSON.parse(ls.get("tz.p." + b, "{}")); } catch (e) {}
  PKEYS.forEach(k => { if (o[k] != null) ls.set(LS[k], o[k]); });
  try { S.cfg = JSON.parse(ls.get(LS.cfg, "null")); } catch (e) { S.cfg = null; }
  S.tab = "home"; if (S.cfg) await loadCache(); render(); if (S.cfg) pull(); else if (dev()) devPoll();
  toast("اتنقلت لـ " + ((profs().find(x => x.b === b) || {}).n || "الشركة"));
}
function addCompany() { stash(); clearActive(); S.pairMsg = ""; S.adding = true; render(); }
const SUPPORT_WA = "201226898361";            // Tekzah: activation requests

/* ================================================================= helpers */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ls = { get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
             set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };
const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const money = (v, dec, sign = "") => `<span class="num">${sign}${(dec ? nf2 : nf).format(Math.round((+v || 0) * 100) / 100)}</span>`;
const plain = v => (Math.abs(v) >= 1e6 ? nf2.format(Math.round(v / 1e4) / 100) + " م" : Math.abs(v) >= 1e4 ? nf.format(Math.round(v / 100) / 10) + " ألف" : nf.format(Math.round(v)));
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const DAYS = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
const pd = s => { if (!s || s.length < 10) return null; const d = new Date(s.slice(0, 10) + "T00:00:00"); return isNaN(d) ? null : d; };
const dShort = s => { const d = pd(s); return d ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : "—"; };
const dLong = s => { const d = pd(s); return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : "—"; };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysTo = s => { const d = pd(s); return d ? Math.round((d - today()) / 864e5) : null; };
const nDays = n => n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? `${n} أيام` : `${n} يوم`;
const ago = t => {
  if (!t) return "—"; const s = (Date.now() - new Date(t).getTime()) / 1000;
  if (s < 60) return "دلوقتي"; if (s < 3600) { const m = Math.round(s / 60); return `من ${m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m <= 10 ? m + " دقايق" : m + " دقيقة"}`; }
  if (s < 86400) { const h = Math.round(s / 3600); return `من ${h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? h + " ساعات" : h + " ساعة"}`; }
  const d = Math.round(s / 86400); return `من ${nDays(d)}`;
};
const clock = t => { if (!t) return ""; const d = new Date(t); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, "0"); const pm = h >= 12; h = h % 12 || 12; return `${h}:${m} ${pm ? "م" : "ص"}`; };
const norm = s => String(s || "").toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
const initial = s => (String(s || "؟").trim()[0] || "؟");
const BANKS = { "الأهلي": "#0B6B3A", "مصر": "#9E1B32", "CIB": "#004B87", "التجاري": "#004B87", "القاهرة": "#C8102E", "الإسكندرية": "#5A2D82", "قطر": "#7A1F3D",
                "QNB": "#7A1F3D", "HSBC": "#DB0011", "الكويت": "#00539B", "فيصل": "#00703C", "العربي": "#1F5AA6", "البركة": "#7A5C2E", "ADIB": "#00843D", "أبوظبي": "#00843D" };
const bankColor = n => { for (const k in BANKS) if ((n || "").includes(k)) return BANKS[k]; const p = ["#2C5BA8", "#7A4FB5", "#0E7C86", "#A4691A", "#B4432F", "#3F6D2E"]; let s = 0; for (const c of n || "") s += c.charCodeAt(0); return n ? p[s % p.length] : "#4F625B"; };

const I = {  // line icons
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c0-3.6 2.9-5.6 6.5-5.6s6.5 2 6.5 5.6"/><path d="M16 4.6a3.6 3.6 0 0 1 0 6.8M21.5 20c0-2.8-1.6-4.6-4-5.3"/>',
  cheque: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M6.5 14h6M15 10.5h3M6.5 10.5h4"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  refresh: '<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.5"/><path d="M20.5 3.5v5h-5"/>',
  bell: '<path d="M6 8.5a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15 6 8.5"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.5 1.3A4 4 0 0 1 17.5 18.5z"/>',
  cloudoff: '<path d="m3 3 18 18"/><path d="M7 18.5a4.5 4.5 0 0 1-1.4-8.8M9.6 6.4a6 6 0 0 1 8.3 4.4A4 4 0 0 1 20.4 17"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.5-4.5"/>',
  back: '<path d="m9 5 7 7-7 7"/>', chev: '<path d="m15 18-6-6 6-6"/>',
  phone: '<path d="M21.5 16.8v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.2 4.7 2 2 0 0 1 4.2 2.5h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.2 10.2a16 16 0 0 0 5.6 5.6l1.2-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  wa: '<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1z"/><path d="M9 9.5c.3 1.8 2.6 4.2 4.5 4.6l1.1-1.1 2 .9c-.2 1.3-1.4 2-2.7 1.7-3-.7-5.6-3.3-6.3-6.3-.3-1.3.4-2.5 1.7-2.7l.9 2z"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
  bank: '<path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  wallet: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H19v4"/><path d="M3 7.5v10A2.5 2.5 0 0 0 5.5 20H21V9H5.5A2.5 2.5 0 0 1 3 6.5"/><circle cx="16.5" cy="14.5" r="1.2"/>',
  truck: '<path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5V16h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  doc: '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/>',
  chart: '<path d="M3 21h18"/><rect x="5" y="11" width="3" height="7" rx="1"/><rect x="10.5" y="6" width="3" height="12" rx="1"/><rect x="16" y="13" width="3" height="5" rx="1"/>',
  factory: '<path d="M3 21V10l5 3.5V10l5 3.5V5h3l1 8h4v8z"/><path d="M7 17h2M12 17h2M17 17h1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>', arrowDn: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5h.01"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>', link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="m3 3 18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>',
  receipt: '<path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>', cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2.5 3.5h3l2.6 12h11l2-8.5H6.5"/>',
};
const ic = (n, size = 20, color = "currentColor", sw = 1.8) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${I[n] || ""}</svg>`;

/* ================================================================= state */
const S = { cfg: null, d: null, at: null, got: null, online: navigator.onLine, loading: false, err: "", stack: [], tab: "home", ui: {} };
try { S.ui = JSON.parse(ls.get(LS.ui, "{}")) || {}; } catch (e) { S.ui = {}; }
const saveUi = () => ls.set(LS.ui, JSON.stringify(S.ui));

/* ================================================================= crypto + data */
const b64u = s => { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
async function unseal(text, keyB64) {
  if (!text || !text.startsWith("TZ1.")) throw new Error("bad");
  const raw = Uint8Array.from(atob(text.slice(4)), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", b64u(keyB64), "AES-GCM", false, ["decrypt"]);
  const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, key, raw.slice(12));
  const stream = new Blob([plainBuf]).stream().pipeThrough(new DecompressionStream("deflate"));
  return JSON.parse(await new Response(stream).text());
}
/* ---- activation (2026-12-01): the QR code holds #P.box.pair (NO data key). The phone registers with its own key pair and waits;
   after Tekzah activates it, the main PC hands it the data key wrapped for this phone only (ECDH P-256 + HKDF + AES-GCM). */
const dev = () => { try { return JSON.parse(ls.get(LS.dev, "null")); } catch (e) { return null; } };
function readCfg() {
  const h = location.hash.slice(1);
  const m = h.match(/^P\.([A-Za-z0-9_-]{20,})\.([A-Za-z0-9_-]{16,})$/);
  if (m) { history.replaceState(null, "", location.pathname + location.search); startPair(m[1], m[2]); }
  else if (/^[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{40,}$/.test(h)) { history.replaceState(null, "", location.pathname + location.search); S.pairMsg = OLD_PC; }
  try { return JSON.parse(ls.get(LS.cfg, "null")); } catch (e) { return null; }
}
const OLD_PC = "البرنامج على الكمبيوتر لسه النسخة القديمة — حدّثه للنسخة الجديدة وافتح «تطبيق الموبايل» تاني وامسح الكود";
function cfgFromText(t) {
  t = String(t || "").trim();
  const m = t.match(/#?P\.([A-Za-z0-9_-]{20,})\.([A-Za-z0-9_-]{16,})/);
  if (!m) { if (/#[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{40,}/.test(t)) { S.pairMsg = OLD_PC; render(); } return m ? true : (S.pairMsg === OLD_PC ? "old" : false); }
  startPair(m[1], m[2]); return true;
}
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const b64e = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function phoneCode(pubRaw) { const h = new Uint8Array(await crypto.subtle.digest("SHA-256", pubRaw)); return [...h.slice(0, 6)].map(x => ALPHA[x % ALPHA.length]).join(""); }
const devName = () => { const u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : "موبايل"; };
async function startPair(b, p) {
  let d = dev();
  if (!d || d.b !== b) {
    const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pub = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)); const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    d = { b, p, pub: b64e(pub), jwk, code: await phoneCode(pub), name: devName(), st: "new" };
  } else d.p = p;
  ls.set(LS.dev, JSON.stringify(d));
  if (S.cfg && S.cfg.b !== b) { stash(); clearActive(); ls.set(LS.dev, JSON.stringify(d)); }
  render(); await devRegister(); devPoll();
}
async function devRegister() {
  const d = dev(); if (!d || d.st === "sent") return;
  try { await rpc("tz_dev_req", { p_box: d.b, p_pair: d.p, p_code: d.code, p_pub: d.pub, p_name: d.name }); d.st = "sent"; ls.set(LS.dev, JSON.stringify(d)); S.devErr = ""; }
  catch (e) { S.devErr = /bad pair/.test(String(e.message)) ? "pair" : "net"; }
  render();
}
async function unwrapKey(wrapped, d) {
  const raw = b64u(wrapped.slice(3)); const ep = raw.slice(0, 65), iv = raw.slice(65, 77), ct = raw.slice(77);
  const priv = await crypto.subtle.importKey("jwk", d.jwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const epk = await crypto.subtle.importKey("raw", ep, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const bits = await crypto.subtle.deriveBits({ name: "ECDH", public: epk }, priv, 256);
  const hk = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  const kek = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: new TextEncoder().encode(`TZ-WRAP|${d.b}|${d.code}`) }, hk, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  return b64e(new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, kek, ct)));
}
/* asks Supabase whether this phone is active; returns "active" (and stores the key) / "pending" / "expired" / "bad" / "gone" / "net" */
async function devCheck() {
  const d = dev(); if (!d) return "gone";
  try {
    if (d.st !== "sent") await devRegister();
    const rows = await (await rpc("tz_dev_get", { p_box: d.b, p_code: d.code, p_pub: d.pub })).json(); const r = rows && rows[0];
    if (!r) { d.st = "new"; ls.set(LS.dev, JSON.stringify(d)); return "gone"; }
    d.until = r.until || ""; ls.set(LS.dev, JSON.stringify(d));
    if (r.status === "active" && r.wrapped) {
      const k = await unwrapKey(r.wrapped, d);
      if (!S.cfg || S.cfg.k !== k || S.cfg.b !== d.b) { S.cfg = { b: d.b, k }; ls.set(LS.cfg, JSON.stringify(S.cfg)); }
      return "active";
    }
    return r.status || "pending";
  } catch (e) { return "net"; }
}
let _pollT = null;
async function devPoll() {
  clearTimeout(_pollT); if (S.cfg && S.d) return;
  const st = await devCheck(); S.devSt = st;
  if (st === "active") { toast("اتفعّل الموبايل ✓"); render(); pull(); return; }
  render(); _pollT = setTimeout(devPoll, st === "net" ? 20000 : 8000);
}
async function sendAct() {
  const raw = ($("#act") || {}).value || ""; const d = dev(); if (!d || !raw.trim()) { toast("الصق كود التفعيل"); return; }
  const m = raw.toUpperCase().replace(/\s+/g, "").match(/M\d{6}-[A-Z2-7][A-Z2-7-]{20,}/);          // the code inside a whole pasted message
  if (!m) { toast("ده مش كود تفعيل — انسخ السطر اللي بيبدأ بـ M"); return; }
  try { await rpc("tz_dev_act", { p_box: d.b, p_code: d.code, p_act: m[0] }); toast("اتبعت — بيتفعّل خلال دقيقة"); S.devSt = "pending"; devPoll(); }
  catch (e) { toast("مفيش إنترنت — جرّب تاني"); }
}
function actWa() {
  const d = dev(); if (!d) return; const c = `${d.code.slice(0, 3)}-${d.code.slice(3)}`;
  const t = `طلب تفعيل تطبيق TEKZAH متابعة\nكود الموبايل: ${c}\nالجهاز: ${d.name}\nرقم الربط: ${d.b}`;
  location.href = `https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent(t)}`;
}
function scrWait() {
  const d = dev(); const c = d ? `${d.code.slice(0, 3)}-${d.code.slice(3)}` : "";
  const st = S.devSt; const msg = S.devErr === "pair" ? "الكود اللي اتمسح قديم — امسح الكود اللي ظاهر دلوقتي على البرنامج" : st === "bad" ? "كود التفعيل ده مش صحيح للموبايل ده — اتأكد إنك نسخته كامل"
    : st === "expired" ? "مدة تفعيل الموبايل ده خلصت — كلّم تكزه للتجديد" : st === "gone" && d && d.st === "sent" ? "الموبايل ده اتفصل من البرنامج — امسح الكود تاني" : S.devErr === "net" || st === "net" ? "مفيش إنترنت — هيحاول لوحده" : "";
  return `<div class="pair"><div class="steps2"><span class="ok">✓ مسح الكود</span><span class="on">التفعيل</span><span>البيانات</span></div>
    <img class="logo" src="tz-icon-192.png" alt=""><h1>الموبايل ده مستني التفعيل</h1>
    <p>ابعت الكود ده لـ تكزه علشان يتفعّل — ومحدش يشوف أي بيانات قبل التفعيل.</p>
    ${msg ? `<div class="ban ${st === "net" || S.devErr === "net" ? "warn" : "err"}">${ic("alert", 18)} ${esc(msg)}</div>` : ""}
    <div class="pcode">${esc(c)}</div>
    <button class="btn" onclick="actWa()">${ic("wa", 18)} ابعت الكود لتكزه واتساب</button>
    <div class="card"><small class="mute">لو وصلك كود التفعيل، الصقه هنا:</small><input class="field" id="act" placeholder="M…" style="margin-top:6px;direction:ltr;text-align:center">
      <button class="btn sec" style="margin-top:8px" onclick="sendAct()">${ic("lock", 18)} تفعيل</button></div>
    <small class="mute" style="text-align:center">${ic("lock", 12)} مفتاح فك تشفير البيانات بيوصل للموبايل ده بس، وبعد التفعيل بس.</small>
    <button class="btn sec" onclick="unlink()">إلغاء</button></div>`;
}
async function loadCache() {
  const t = ls.get(LS.data); if (!t || !S.cfg) return false;
  try { S.d = await unseal(t, S.cfg.k); S.at = ls.get(LS.at); S.got = ls.get(LS.got); return true; } catch (e) { return false; }
}
async function pull(manual) {
  if (!S.cfg || S.loading) return; S.loading = true; S.err = ""; refreshTopState();
  try {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
    if (S.d && S.at && !S.noVer) {                    // ask «anything new?» first (a few bytes) — download the data only when it changed
      const v = await fetch(`${SB_URL}/rest/v1/rpc/tz_ver`, { method: "POST", signal: ctl.signal, cache: "no-store",
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: S.cfg.b }) });
      if (v.ok) {
        const at = await v.json();
        if (at && new Date(at).getTime() === new Date(S.at).getTime()) {
          clearTimeout(tm); S.online = true; S.got = new Date().toISOString(); ls.set(LS.got, S.got); if (manual) toast("البيانات محدّثة ✓"); return;
        }
      } else if (v.status === 404) S.noVer = true;      // tz_ver not on Supabase yet: old way
    }
    const r = await fetch(`${SB_URL}/rest/v1/rpc/tz_get`, { method: "POST", signal: ctl.signal, cache: "no-store",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: S.cfg.b }) });
    clearTimeout(tm);
    if (!r.ok) throw new Error("http " + r.status);
    const rows = await r.json(); S.online = true;
    if (!rows || !rows.length) { S.err = "nodata"; }
    else if (rows[0].updated_at !== S.at || !S.d) {
      const d = await unseal(rows[0].data, S.cfg.k);
      S.d = d; S.at = rows[0].updated_at; ls.set(LS.data, rows[0].data); ls.set(LS.at, S.at); saveProf(S.cfg.b, d.company); appBadge();
    }
    S.got = new Date().toISOString(); ls.set(LS.got, S.got);
    if (manual) toast("اتحدّثت البيانات ✓");
  } catch (e) {
    const keyErr = e && e.name === "OperationError";
    if (keyErr && dev() && !S._rekey) {                        // the main PC changed the data key: fetch the one handed to this phone
      S._rekey = true; S.loading = false; const st = await devCheck(); S._rekey = false;
      if (st === "active") return pull(manual);
      S.devSt = st; if (st !== "net") { S.err = "gone"; [LS.cfg, LS.data].forEach(ls.del); S.cfg = null; S.d = null; devPoll(); }
    }
    if (keyErr && !dev()) {                                     // linked before activation existed (old QR): scan the new code
      [LS.cfg, LS.data, LS.at, LS.got].forEach(ls.del); S.cfg = null; S.d = null; S.pairMsg = "اتغيّرت طريقة الربط — امسح الكود الجديد من البرنامج وفعّل الموبايل";
    }
    S.online = keyErr; S.err = S.err === "gone" ? "gone" : keyErr ? "key" : "net";
    if (manual) toast(S.err === "key" ? "مستني المفتاح الجديد من البرنامج" : S.err === "gone" ? "الموبايل محتاج تفعيل" : "مفيش إنترنت — بتعرض آخر بيانات");
  } finally { S.loading = false; render(); flushOut(); }
}

/* ================================================================= «تحصيل / صرف من الموبايل» (2026-12-04)
   The receipt is kept on the phone (outbox, per company), sealed with the company's data key and handed to the inbox when online.
   The main PC records it once and the next data shows ✓ + the official number (S.d.mdone). */
const outKey = () => "tz.out." + ((S.cfg && S.cfg.b) || "");
function outbox() { try { return JSON.parse(ls.get(outKey(), "[]")) || []; } catch (e) { return []; } }
function saveOut(l) { ls.set(outKey(), JSON.stringify(l)); }
function outState(o) { const dn = (S.d && S.d.mdone || {})[o.id]; return dn ? (dn[0] === "ok" ? ["ok", dn[1]] : ["bad", dn[1]]) : [o.st === "sent" ? "sent" : "q", ""]; }
function pendFor(kind, id) { return outbox().filter(o => o.k === kind && o.pid == id && ["q", "sent"].includes(outState(o)[0])).reduce((a, o) => a + (+o.a || 0), 0); }
async function sealOut(obj) {
  const raw = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("deflate"));
  const plain = new Uint8Array(await new Response(raw).arrayBuffer()); const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", b64u(S.cfg.k), "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain)); const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  let bin = ""; for (let i = 0; i < all.length; i += 8192) bin += String.fromCharCode(...all.subarray(i, i + 8192)); return "TZ1." + btoa(bin);
}
let _flushing = false;
async function flushOut() {
  if (_flushing || !S.cfg || !navigator.onLine) return; const d = dev(); if (!d) return; _flushing = true;
  try {
    let l = outbox(), ch = false; const week = Date.now() - 7 * 864e5;
    for (const o of l) {
      if (o.st !== "q" || outState(o)[0] !== "q") continue;
      try { const { st, tmp, at, ...body } = o; await rpc("tz_in_put", { p_box: d.b, p_code: d.code, p_pub: d.pub, p_id: o.id, p_data: await sealOut(body) }); o.st = "sent"; ch = true; }
      catch (e) { o.err = String(e.message || e).slice(0, 80); ch = true; break; }
    }
    const keep = l.filter(o => !(["ok", "bad"].includes(outState(o)[0]) && o.at < week)); if (keep.length !== l.length) { l = keep; ch = true; }
    if (ch) { saveOut(l); render(); }
  } finally { _flushing = false; }
}
setInterval(flushOut, 45000);

S.pf = null;
function payStart(kind, id) {
  const p = ((kind === "c" ? S.d.cust : S.d.sup) || []).find(x => x.id == id); if (!p) return;
  S.pf = { k: kind, pid: id, pn: p.n, a: "", mi: 0, b: "", r: "", due: "", d: (S.d.today || new Date().toISOString().slice(0, 10)), n: "", ph: "" };
  push("pay", scrPay);
}
const pfSet = (f, v) => { if (S.pf) S.pf[f] = v; };
function scrPay() {
  const f = S.pf; if (!f) return scrMissing(); const isC = f.k === "c"; const pm = S.d.pmc || [["نقدي", "نقدي", ""]]; const cur = pm[f.mi] || pm[0]; const chq = cur[1] === "شيك بنكي";
  return `<div class="screen">${topBar(isC ? "سند قبض" : "سند صرف", f.pn)}<div class="body" style="padding-top:6px">
    <div class="card"><label class="fl">المبلغ</label><input class="inp big" id="pa" inputmode="decimal" placeholder="0" value="${esc(f.a)}" oninput="pfSet('a', this.value)">
      <label class="fl">${isC ? "طريقة الدفع / يدخل في" : "طريقة الدفع / يطلع من"}</label>
      <div class="pmlist">${pm.map((x, i) => pmRow(x, i, i === f.mi)).join("")}</div>
      ${chq ? `<label class="fl">البنك</label><input class="inp" value="${esc(f.b)}" oninput="pfSet('b', this.value)" placeholder="البنك الأهلي">
        <label class="fl">رقم الشيك</label><input class="inp" inputmode="numeric" value="${esc(f.r)}" oninput="pfSet('r', this.value)">
        <label class="fl">تاريخ الاستحقاق</label>${dateBox(f.due, "due")}
        ${isC ? `<label class="photo">${f.ph ? `<img src="${f.ph}">` : "📷 صوّر الشيك (اختياري)"}<input type="file" accept="image/*" capture="environment" hidden onchange="payPhoto(this)"></label>` : ""}`
      : `<label class="fl">رقم العملية / ملاحظة الدفع (اختياري)</label><input class="inp" value="${esc(f.r)}" oninput="pfSet('r', this.value)">`}
      <label class="fl">التاريخ</label>${dateBox(f.d, "d")}
      <label class="fl">ملاحظة</label><input class="inp" value="${esc(f.n)}" oninput="pfSet('n', this.value)" placeholder="${isC ? "من الحاج محمود — دفعة ديسمبر" : "دفعة من الحساب"}">
      <button class="btn" style="width:100%;margin-top:14px" onclick="paySave()">✔ حفظ السند</button>
      <p class="mute" style="font-size:12px;margin-top:8px;text-align:center">بيتسجل حتى من غير نت، وبيتبعت للبرنامج لوحده أول ما النت يرجع</p></div>
  </div></div>`;
}
async function payPhoto(inp) {
  const fl = inp.files && inp.files[0]; if (!fl) return;
  try {
    const img = await createImageBitmap(fl); const sc = Math.min(1, 1100 / Math.max(img.width, img.height));
    const cv = document.createElement("canvas"); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    S.pf.ph = cv.toDataURL("image/jpeg", 0.62); render();
  } catch (e) { toast("مقدرناش نقرا الصورة"); }
}
function paySave() {
  const f = S.pf; const a = parseFloat(String(f.a).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/,/g, ""));
  if (!(a > 0)) return toast("اكتب المبلغ");
  const pm = (S.d.pmc || [["نقدي", "نقدي", ""]])[f.mi] || ["نقدي", "نقدي", ""]; const chq = pm[1] === "شيك بنكي";
  if (chq && (!f.r || !f.due)) return toast("اكتب رقم الشيك وتاريخ الاستحقاق");
  const n = (+ls.get("tz.outn", "0") || 0) + 1; ls.set("tz.outn", String(n));
  const o = { id: (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12)), k: f.k, pid: f.pid, pn: f.pn, a,
              m: pm[1], b: chq ? f.b : pm[2], r: f.r, due: chq ? f.due : "", d: f.d, n: f.n, ph: chq ? f.ph : "", at: Date.now(), st: "q", tmp: "M-" + String(n).padStart(4, "0") };
  const l = outbox(); l.unshift(o); saveOut(l); S.pf = null; S.lastOut = o.id;
  S.stack.pop(); push("outd", () => scrOutDone(o.id)); flushOut();
}
function outRow(o) {
  const [st, no] = outState(o); const tag = st === "ok" ? `<span class="tag up">✓ ${o.k === "c" ? "سند قبض" : "سند صرف"} ${esc(no)}</span>` : st === "bad" ? `<span class="tag dn">✗ ${esc(no)}</span>` : `<span class="tag am">⏳ ${st === "sent" ? "وصل — مستني البرنامج" : "مستني النت"}</span>`;
  return `<div class="li" onclick="push('outd', () => scrOutDone('${o.id}'))"><span class="av">${ic("receipt", 18)}</span><div class="tx"><div>${esc(o.pn)} · ${money(o.a)}</div><small>${o.k === "c" ? "تحصيل" : "صرف"} · ${esc(o.m)} · ${esc(dShort(o.d))}</small></div>${tag}</div>`;
}
function scrOutDone(id) {
  const o = outbox().find(x => x.id === id); if (!o) return scrMissing(); const [st, no] = outState(o); const isC = o.k === "c";
  return `<div class="screen">${topBar(isC ? "سند قبض" : "سند صرف", o.pn)}<div class="body" style="padding-top:6px">
    <div class="card" style="text-align:center;padding:18px"><div style="font-size:40px">🧾</div><b style="font-size:17px">${st === "ok" ? `${isC ? "سند قبض" : "سند صرف"} رقم ${esc(no)}` : `سند مؤقت ${esc(o.tmp)}`}</b>
      <div class="mute">${esc(o.pn)} · ${esc(o.m)}${o.b ? " · " + esc(o.b) : ""}</div><div style="font-size:30px;font-weight:800;color:var(--g,#042C25);margin:6px 0">${money(o.a)} ج</div>
      ${st === "ok" ? `<span class="tag up">✓ اتسجل في البرنامج</span>` : st === "bad" ? `<span class="tag dn">✗ البرنامج رفضه: ${esc(no)}</span>` : `<span class="tag am">⏳ ${st === "sent" ? "وصل — البرنامج هيسجّله أول ما يشتغل" : "مستني النت — هيتبعت لوحده"}</span>`}
      ${o.ph ? `<img src="${o.ph}" style="width:100%;border-radius:12px;margin-top:10px">` : ""}</div>
    ${isC ? `<button class="btn" style="width:100%;background:#25D366" onclick="shareOut('${o.id}')">${ic("wa", 18)} ابعت صورة السند للعميل</button>` : ""}
    <div class="card" style="margin-top:12px"><h3>آخر السندات من الموبايل ده</h3>${outbox().slice(0, 8).map(outRow).join("")}</div>
  </div></div>`;
}
async function shareOut(id) {
  const o = outbox().find(x => x.id === id); if (!o) return; const [st, no] = outState(o);
  const doc = { file: `سند_قبض_${st === "ok" ? no : o.tmp}`, title: st === "ok" ? `سند قبض رقم ${no}` : `سند قبض ${o.tmp}`, text: `سند قبض — ${money(o.a)} ج`, party: o.pn,
                sub: `التاريخ ${o.d}`, head: ["البيان", "القيمة"], w: [.45, .55], totals: [],
                body: [["المبلغ", N2(o.a) + " ج"], ["طريقة الدفع", o.m], ["البنك / الحساب", o.b], ["رقم الشيك / المرجع", o.r], ["الاستحقاق", o.due], ["ملاحظة", o.n]].filter(x => x[1]) };
  try {
    await document.fonts.load("700 20px Cairo"); const blob = await drawDoc(doc); const file = new File([blob], doc.file + ".png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: doc.title }); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
  } catch (e) { if (!(e && e.name === "AbortError")) toast("مقدرناش نعمل الصورة"); }
}
const open_outbox = () => push("outl", () => `<div class="screen">${topBar("سندات من الموبايل", "")}<div class="body" style="padding-top:4px"><div class="card">${outbox().map(outRow).join("") || `<div class="empty">لسه مفيش سندات اتسجلت من الموبايل ده</div>`}</div></div></div>`);

/* «محتاج تتصرف النهارده» (2026-12-04): only what needs action, each with its button */
function todayCard(d, k) {
  const t = d.today || ""; const items = [];
  const due = (d.chq || []).map((c, i) => [c, i]).filter(([c]) => c[10] && c[10] <= t && c[2] - c[3] > 0.004 && !["محصل", "مباع", "مرتد", "مرتد له"].includes(c[8]));
  due.slice(0, 2).forEach(([c, i]) => items.push(`<div class="li"><span class="av" style="background:#FDECEC;color:#B42318">${ic("cheque", 18)}</span><div class="tx"><div>شيك ${money(c[2] - c[3])} — ${esc(c[1])}</div><small>${c[10] < t ? "متأخر من " + esc(dShort(c[10])) : "مستحق النهارده"} · ${esc(c[4] || "")}</small></div><button class="go" onclick="chqSheet(${i})">تفاصيل</button></div>`));
  if (due.length > 2) items.push(`<div class="li"><span class="av">${ic("cheque", 18)}</span><div class="tx"><div>${due.length - 2} شيكات تانية مستحقة</div></div><button class="go" onclick="tab('chq')">عرض</button></div>`);
  (d.cust || []).filter(c => c.lim > 0 && c.b > c.lim + 0.5).slice(0, 2).forEach(c => {
    const ph = (c.ph || "").replace(/[^\d+]/g, ""), wa = ph ? ph.replace(/^0/, "20").replace(/^\+/, "") : "";
    const m = encodeURIComponent(`السلام عليكم ${c.n}،\nبرجاء العلم إن رصيد حسابكم لدى ${d.company || ""} وصل ${nf.format(c.b)} ج.\nنرجو التكرم بالسداد، وشكراً لحضرتكم.`);
    items.push(`<div class="li"><span class="av" style="background:#FFF4E5;color:#B45309">${ic("alert", 18)}</span><div class="tx" onclick="open_cust(${c.id})"><div>${esc(c.n)} عدّى حد الائتمان</div><small>${money(c.b)} من ${money(c.lim)}</small></div>${wa ? `<a class="go w" href="https://wa.me/${esc(wa)}?text=${m}" target="_blank">تذكير</a>` : `<button class="go" onclick="open_cust(${c.id})">فتح</button>`}</div>`);
  });
  const old = (d.cust || []).filter(c => c.ag && c.ag[3] > 0.5); if (old.length) items.push(`<div class="li"><span class="av" style="background:#FFF4E5;color:#B45309">${ic("alert", 18)}</span><div class="tx"><div>${old.length} عملاء عليهم فلوس +90 يوم</div><small>إجمالي ${money(old.reduce((a, c) => a + c.ag[3], 0))} ج</small></div><button class="go" onclick="oldSheet()">عرض</button></div>`);
  const low = (d.stk || []).filter(x => ["low", "out", "neg"].includes(x[6]) && x[5] > 0); if (low.length) items.push(`<div class="li"><span class="av" style="background:#E6EEFB;color:#2C5BA8">${ic("box", 18)}</span><div class="tx"><div>${low.length} أصناف قرّبت تخلص</div><small>${esc(low.slice(0, 3).map(x => x[1]).join(" · "))}</small></div><button class="go" onclick="S.ui.sf='low';saveUi();tab('stock')">عرض</button></div>`);
  const pend = outbox().filter(o => ["q", "sent"].includes(outState(o)[0])); if (pend.length) items.push(`<div class="li"><span class="av" style="background:#FFF4E5;color:#B45309">⏳</span><div class="tx"><div>${pend.length} سند من الموبايل مستني</div><small>${money(pend.reduce((a, o) => a + o.a, 0))} ج</small></div><button class="go" onclick="open_outbox()">عرض</button></div>`);
  return items.length ? `<div class="card today"><h3>⚡ محتاج تتصرف النهارده</h3>${items.join("")}</div>` : "";
}
function oldSheet() {
  const old = (S.d.cust || []).filter(c => c.ag && c.ag[3] > 0.5).sort((a, b) => b.ag[3] - a.ag[3]);
  sheet(`<h2 style="font-size:17px;font-weight:800;margin-bottom:6px">عملاء عليهم فلوس من أكتر من 90 يوم</h2>${old.map(c => `<div class="li" onclick="closeSheet(true);open_cust(${c.id})"><span class="av">${esc(initial(c.n))}</span><div class="tx"><div>${esc(c.n)}</div><small>الرصيد ${money(c.b)}</small></div><div class="vl"><b class="dn">${money(c.ag[3])}</b><small>+90 يوم</small></div></div>`).join("")}`);
}

/* ================================================================= derived numbers */
function sumDays(arr, from, to, col = 1) { let s = 0; for (const r of arr || []) if (r[0] >= from && r[0] <= to) s += r[col]; return s; }
function K() {
  const d = S.d, t = d.today || iso(today()); const dt = pd(t);
  const m0 = t.slice(0, 8) + "01"; const pm = new Date(dt.getFullYear(), dt.getMonth() - 1, 1);
  const pm0 = iso(pm), pmT = iso(new Date(dt.getFullYear(), dt.getMonth() - 1, Math.min(dt.getDate(), new Date(dt.getFullYear(), dt.getMonth(), 0).getDate())));
  const yd = iso(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - 1));
  const open = (d.chq || []).filter(c => !["محصل", "مباع", "مرتد", "مرتد له"].includes(c[8]) && c[2] - c[3] > 0.004);
  const late = open.filter(c => c[10] && daysTo(c[10]) < 0), week = open.filter(c => c[10] && daysTo(c[10]) >= 0 && daysTo(c[10]) <= 7);
  return {
    t, sales: sumDays(d.dsal, t, t), coll: sumDays(d.dsal, t, t, 2), salesY: sumDays(d.dsal, yd, yd),
    msales: sumDays(d.dsal, m0, t), mcoll: sumDays(d.dsal, m0, t, 2), pmsales: sumDays(d.dsal, pm0, pmT),
    mpur: sumDays(d.dpur, m0, t), mpay: sumDays(d.dpur, m0, t, 2),
    open, late, week, lateSum: late.reduce((a, c) => a + c[2] - c[3], 0), weekSum: week.reduce((a, c) => a + c[2] - c[3], 0),
    tr: (d.trt && d.trt.total) || (d.tr || []).reduce((a, x) => a + x[2], 0),
    low: (d.stk || []).filter(x => ["low", "out", "neg"].includes(x[6])).length,
    alerts: (d.alr || []).reduce((a, x) => a + (x.n || 0), 0) + late.length,
  };
}
const pct = (a, b) => (b ? Math.round((a - b) / Math.abs(b) * 100) : null);

/* ================================================================= charts */
function bars(series, opt = {}) {
  // series: [{label, a, b}] a = main (green), b = second (gold)
  const W = 340, H = 170, pad = 22, n = series.length || 1; const mx = Math.max(1, ...series.map(s => Math.max(s.a, s.b || 0)));
  const bw = (W - pad) / n; const y = v => H - 22 - (v / mx) * (H - 38);
  let g = ""; for (let i = 0; i <= 3; i++) { const yy = 16 + i * (H - 38) / 3; g += `<line x1="0" x2="${W}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-dasharray="3 4"/>`; }
  g += `<text x="${W}" y="12" text-anchor="end">${plain(mx)}</text>`;
  series.forEach((s, i) => {
    const x = W - pad / 2 - (i + 1) * bw + bw * 0.18; const w = bw * 0.64; const two = s.b !== undefined;
    const w1 = two ? w / 2 - 1 : w;
    g += `<rect x="${x}" y="${y(s.a)}" width="${w1}" height="${Math.max(0, H - 22 - y(s.a))}" rx="3" fill="${opt.c1 || "#0B6B53"}"/>`;
    if (two) g += `<rect x="${x + w1 + 2}" y="${y(s.b)}" width="${w1}" height="${Math.max(0, H - 22 - y(s.b))}" rx="3" fill="${opt.c2 || "#DAA75A"}"/>`;
    if (!opt.every || i % opt.every === 0 || i === n - 1) g += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${esc(s.label)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${g}</svg>`;
}
function seriesDays(arr, n, col2 = 2) {
  const out = []; const t = pd(S.d.today) || today(); const map = {}; for (const r of arr || []) map[r[0]] = r;
  for (let i = n - 1; i >= 0; i--) { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i); const k = iso(d); const r = map[k];
    out.push({ label: n <= 7 ? DAYS[d.getDay()].slice(0, 3) : String(d.getDate()), a: r ? r[1] : 0, b: r ? r[col2] : 0 }); }
  return out;
}
function seriesMonths(arr, n) {
  const t = pd(S.d.today) || today(); const out = [];
  for (let i = n - 1; i >= 0; i--) { const d = new Date(t.getFullYear(), t.getMonth() - i, 1); const k = iso(d).slice(0, 7); let a = 0, b = 0;
    for (const r of arr || []) if (r[0].startsWith(k)) { a += r[1]; b += r[2]; }
    out.push({ label: MONTHS[d.getMonth()].slice(0, 3), a, b, k }); }
  return out;
}

/* ================================================================= ui pieces */
function topBar(title, sub, opts = {}) {
  const back = S.stack.length ? `<button class="back" onclick="goBack()">${ic("back", 20)}</button>` : "";
  return `<div class="head">${back}<h1>${esc(title)}${sub ? `<span class="sub">${sub}</span>` : ""}</h1>${opts.right || ""}</div>`;
}
function syncLine() {
  if (!S.d) return "";
  if (S.loading) return `<div class="sync">${ic("refresh", 13, "#BFE3CD")} بيحدّث…</div>`;
  if (S.err === "key") return `<div class="sync off">${ic("alert", 13, "#FCD9A8")} مستني المفتاح الجديد من البرنامج — بتعرض آخر بيانات</div>`;
  if (!S.online) return `<div class="sync off">${ic("cloudoff", 13, "#FCD9A8")} مفيش إنترنت — بتعرض آخر بيانات: ${esc(dShort(S.d.at))} ${esc(clock(S.d.at))}</div>`;
  const age = (Date.now() - new Date(S.d.at).getTime()) / 6e4;
  const pcNote = age > 30 ? ` · آخر رفع من البرنامج ${ago(S.d.at)}` : "";
  return `<div class="sync">${ic("cloud", 13, "#BFE3CD")} متصل — البيانات ${ago(S.d.at)}${pcNote}</div>`;
}
function nav() {
  const t = [["home", "home", "الرئيسية"], ["cust", "users", "العملاء"], ["chq", "cheque", "الشيكات"], ["sup", "truck", "الموردين"], ["more", "grid", "المزيد"]];
  return `<nav class="nav">${t.map(([k, i, n]) => `<button class="${S.tab === k ? "on" : ""}" onclick="tab('${k}')">${ic(i, 22)}${n}</button>`).join("")}</nav>`;
}
function partyRow(p, kind) {
  const lim = p.lim > 0 ? Math.min(100, Math.round(p.b / p.lim * 100)) : 0; const col = lim >= 90 ? "var(--dn)" : lim >= 70 ? "var(--am)" : "var(--up)";
  const cls = p.b > 0.5 ? (kind === "c" ? "dn" : "am") : p.b < -0.5 ? "up" : "mute";
  const sub = p.lp ? `آخر ${kind === "c" ? "تحصيل" : "سداد"} ${dShort(p.lp)}` : (p.ph ? p.ph : "");
  return `<div class="li" onclick="open_${kind === "c" ? "cust" : "sup"}(${p.id})"><span class="av">${esc(initial(p.n))}</span><div class="tx"><div>${esc(p.n)}</div><small>${esc(sub)}</small>
    ${p.lim > 0 && kind === "c" ? `<div class="lim"><span style="width:${lim}%;background:${col}"></span></div>` : ""}</div>
    <div class="vl"><b class="${cls}">${money(Math.abs(p.b))}</b><small>${p.b < -0.5 ? "ليه عندنا" : p.lim > 0 && kind === "c" ? lim + "% من الحد" : ""}</small></div></div>`;
}
function stamp(c) {
  const mv = c[8] || ""; const d = daysTo(c[10]);
  if (mv === "مرتد" || mv === "مرتد له") return [mv, "var(--dn)"]; if (mv === "محصل") return ["اتحصّل ✓", "var(--mute)"]; if (mv === "مباع") return ["اتباع / اتصرف", "var(--bl)"];
  if (d !== null && d < 0) return [`متأخر ${nDays(-d)}`, "var(--dn)"]; if (d === 0) return ["مستحق النهارده", "var(--am)"];
  if (d !== null && d <= 7) return [`مستحق بعد ${nDays(d)}`, "var(--am)"]; return [mv || "معانا", mv === "في البنك" ? "var(--bl)" : "var(--up)"];
}
function chequeCard(c, i) {
  const [st, col] = stamp(c); const rest = c[2] - c[3]; const p = c[2] ? Math.min(100, c[3] / c[2] * 100) : 0;
  return `<div class="chq" onclick="chqSheet(${i})"><span class="stamp" style="color:${col}">${esc(st)}</span>
    <div class="bk"><span class="bdot" style="background:${bankColor(c[4])}"></span>${esc(c[4] || "بنك")}${c[5] ? " · " + esc(c[5]) : ""}</div>
    <div class="am2">${money(c[2])} <span style="font-size:13px">ج</span></div>
    <div class="who">من: <b>${esc(c[1])}</b>${c[9] ? ` · لأمر: ${esc(c[9])}` : ""}</div>
    <div class="meta"><span>استحقاق ${esc(dLong(c[10]))}</span>${c[0] ? `<span>كود ${esc(c[0])}</span>` : ""}${c[3] > 0 ? `<span>اتدفع ${money(c[3])} · باقي ${money(rest)}</span>` : ""}</div>
    ${c[3] > 0 ? `<div class="pbar"><span style="width:${p}%"></span></div>` : ""}${c[6] ? `<div class="micr">⑈${esc(c[6])}⑈</div>` : ""}</div>`;
}

/* ================================================================= screens */
function scrHome() {
  const d = S.d, k = K(); const hr = new Date().getHours(); const hi = hr < 12 ? "صباح الخير" : "مساء الخير";
  const g = pct(k.msales, k.pmsales); const gy = pct(k.sales, k.salesY);
  const mode = S.ui.hchart || "d";
  const ser = mode === "d" ? seriesDays(d.dsal, 14) : seriesMonths(d.dsal, 12);
  const top = [...(d.cust || [])].filter(c => c.b > 0.5).sort((a, b) => b.b - a.b).slice(0, 5);
  const chqs = [...k.late, ...k.week].sort((a, b) => (a[10] || "").localeCompare(b[10] || "")).slice(0, 4);
  return `<div class="screen">
  <div class="top ${S.online ? "" : "offline"}"><div class="bar"><h1>${hi}${d.user ? "، " + esc(d.user) : ""}<small ${companies().length > 1 ? `onclick="companySheet()" style="text-decoration:underline dotted"` : ""}>${esc(d.company || "TEKZAH")}${companies().length > 1 ? " ▾" : ""}</small></h1>
    <button class="ibtn" onclick="open_search()">${ic("search", 20, "#fff")}</button>
    <button class="ibtn" onclick="open_alerts()">${ic("bell", 20, "#fff")}${k.alerts ? `<span class="dot">${k.alerts > 99 ? "99+" : k.alerts}</span>` : ""}</button>
    <button class="ibtn ${S.loading ? "spinning" : ""}" onclick="pull(true)">${ic("refresh", 20, "#fff")}</button></div>
    ${syncLine()}
  </div>
  <div class="body">
    ${!S.online && S.d ? `<div class="ban warn">${ic("cloudoff", 18)}<div>إنت أوفلاين دلوقتي. كل اللي قدامك محفوظ على الموبايل، وهيتحدّث لوحده أول ما النت يرجع.</div></div>` : ""}
    ${liqCard(d, k)}
    <div class="hsearch" onclick="open_search()">${ic("search", 18, "var(--mute)")}<span>دوّر على عميل، فاتورة، شيك، صنف…</span></div>
    ${todayCard(d, k)}
    <div class="g2">
      <div class="kpi"><small>مبيعات النهارده</small><b>${money(k.sales)}</b><i>${gy === null ? "—" : `<span class="tag ${gy >= 0 ? "up" : "dn"}">${gy >= 0 ? "▲" : "▼"} ${Math.abs(gy)}%</span> عن امبارح`}</i></div>
      <div class="kpi"><small>تحصيل النهارده</small><b class="up">${money(k.coll)}</b><i>نقدي وشيكات وتحويلات</i></div>
      <div class="kpi"><small>مبيعات الشهر</small><b>${money(k.msales)}</b><i>${g === null ? "أول شهر" : `<span class="tag ${g >= 0 ? "up" : "dn"}">${g >= 0 ? "▲" : "▼"} ${Math.abs(g)}%</span> عن الشهر اللي فات`}</i></div>
      <div class="kpi"><small>تحصيل الشهر</small><b>${money(k.mcoll)}</b><i>${k.msales ? Math.round(k.mcoll / k.msales * 100) + "% من المبيعات" : "—"}</i></div>
      <div class="kpi" onclick="tab('cust')"><small>${d.k.ar < 0 ? "رصيد للعملاء عندنا" : "مستحق على العملاء"}</small><b class="dn">${money(Math.abs(d.k.ar))}</b><i>${d.k.nc} عميل</i></div>
      <div class="kpi" onclick="open_sups()"><small>${d.k.ap < 0 ? "رصيد لينا عند الموردين" : "مستحق للموردين"}</small><b class="${d.k.ap < 0 ? "up" : "am"}">${money(Math.abs(d.k.ap))}</b><i>${d.k.ns} مورد</i></div>
    </div>
    <div class="card"><h3>المبيعات والتحصيل <span class="seg"><button class="${mode === "d" ? "on" : ""}" onclick="setUi('hchart','d')">14 يوم</button><button class="${mode === "m" ? "on" : ""}" onclick="setUi('hchart','m')">12 شهر</button></span></h3>
      ${bars(ser, { every: mode === "d" ? 2 : 1 })}<div class="legend"><span><i style="background:#0B6B53"></i>المبيعات</span><span><i style="background:#DAA75A"></i>التحصيل</span></div></div>
    <div class="card"><h3>${ic("cheque", 18)} شيكات محتاجة متابعة <span class="more" onclick="tab('chq')">الكل ${ic("chev", 14)}</span></h3>
      ${chqs.length ? chqs.map(c => { const [st, col] = stamp(c); return `<div class="li" onclick="chqSheet(${S.d.chq.indexOf(c)})"><span class="av" style="background:${bankColor(c[4])}22;color:${bankColor(c[4])}">${ic("bank", 18)}</span>
        <div class="tx"><div>${esc(c[1])}</div><small>${esc(c[4] || "")} · ${esc(dShort(c[10]))}</small></div><div class="vl"><b>${money(c[2] - c[3])}</b><small style="color:${col}">${esc(st)}</small></div></div>`; }).join("")
        : `<div class="empty" style="padding:14px">مفيش شيكات مستحقة الأسبوع ده ✓</div>`}
      ${k.late.length ? `<div class="ban err" style="margin-top:8px">${ic("alert", 16)} ${k.late.length} شيك متأخر بإجمالي ${money(k.lateSum)} ج</div>` : ""}</div>
    ${lowCard(d)}
    <div class="card"><h3>${ic("users", 18)} أعلى مديونيات <span class="more" onclick="tab('cust')">الكل ${ic("chev", 14)}</span></h3>${top.map(c => partyRow(c, "c")).join("") || `<div class="empty" style="padding:14px">مفيش مديونيات</div>`}</div>
    <div class="tiles">
      ${tile("open_tr()", "bank", "الخزنة والبنوك", "#0B6B53")}${tile("open_sups()", "truck", "الموردين", "#A4691A")}${tile("open_inv()", "doc", "الفواتير", "#2C5BA8")}
      ${tile("open_rep()", "chart", "التقارير", "#7A4FB5")}${tile("open_prod()", "factory", "الإنتاج", "#0E7C86")}${tile("open_alerts()", "bell", "التنبيهات", "#B4432F", k.alerts)}
    </div>
  </div>${nav()}</div>`;
}
function lowCard(d) {
  const low = (d.stk || []).map((x, i) => [x, i]).filter(([x]) => ["low", "out", "neg"].includes(x[6]) && x[5] > 0);
  if (!low.length) return "";
  return `<div class="card"><h3>${ic("box", 18)} أصناف قرّبت تخلص <span class="more" onclick="S.ui.sf='low';saveUi();tab('stock')">الكل ${low.length} ${ic("chev", 14)}</span></h3>
    ${low.slice(0, 3).map(([x, i]) => `<div class="li" onclick="stkSheet(${i})"><span class="av" style="background:var(--ambg,#FDF2E3);color:var(--am)">${ic("box", 18)}</span><div class="tx"><div>${esc(x[1])}</div><small>الحد الأدنى ${nf.format(x[5])} ${esc(x[2])}</small></div><div class="vl"><b class="${x[4] <= 0 ? "dn" : "am"}">${money(x[4], 1)}</b></div></div>`).join("")}</div>`;
}
function companies() { const l = profs(); if (S.cfg && !l.some(x => x.b === S.cfg.b)) l.push({ b: S.cfg.b, n: S.d && S.d.company }); return l; }
function companySheet() {
  const l = companies(); if (l.length < 2) return;
  sheet(`<h2 style="font-size:17px;font-weight:700;margin-bottom:6px">الشركات</h2>${l.map(x => `<div class="li" onclick="switchTo('${x.b}')"><span class="av">${esc(initial(x.n || "ش"))}</span><div class="tx"><div>${esc(x.n || "شركة")}</div></div>${x.b === S.cfg.b ? `<span class="tag up">✓</span>` : ""}</div>`).join("")}
    <button class="btn sec" style="margin-top:10px" onclick="addCompany()">＋ إضافة شركة تانية</button>`);
}
/* treasury + banks total: at the bottom of the home screen, hidden until the eye is tapped (owner 2026-12-01, privacy) */
function liqCard(d, k) {
  const on = !!S.showTr; const t = d.trt || {}; const hide = "••••••";
  return `<div class="liq"><div class="sp" onclick="${on ? "open_tr()" : ""}"><small>إجمالي الخزنة والبنوك</small><b class="${on ? "show" : ""}">${on ? money(k.tr) : hide} <span style="font-size:15px">ج</span></b>
    ${on ? `<div class="row2"><span>${ic("wallet", 13, "#CFE3DB")} خزنة ${money(t.cash || 0)}</span><span>${ic("bank", 13, "#CFE3DB")} بنوك ${money(t.bank || 0)}</span>${t.wallet ? `<span>محافظ ${money(t.wallet)}</span>` : ""}</div>` : ""}</div>
    <button class="eye" onclick="toggleLiq()" aria-label="إظهار">${ic(on ? "eyeoff" : "eye", 22, "#fff")}</button></div>`;
}
/* 1.2.7: the eye only redraws the total card (redrawing the whole screen made it blink) */
function toggleLiq() {
  S.showTr = !S.showTr; const el = $(".liq"); if (!el || !S.d) return render();
  const t = document.createElement("div"); t.innerHTML = liqCard(S.d, K()); const n = t.firstElementChild; el.replaceWith(n);
  if (S.showTr) countUp(n.querySelectorAll("b"));
}
function tile(on, icon, name, col, badge) {
  return `<button class="tile" onclick="${on}">${badge ? `<span class="badge">${badge}</span>` : ""}<span class="ti" style="background:${col}18;color:${col}">${ic(icon, 22)}</span>${name}</button>`;
}

function listScreen(kind) {
  const isC = kind === "c"; const all = (isC ? S.d.cust : S.d.sup) || []; const key = isC ? "cq" : "sq", sk = isC ? "cs" : "ss";
  const q = norm(S.ui[key] || ""); const sort = S.ui[sk] || "b";
  let rows = all.filter(p => !q || norm(p.n).includes(q) || (p.ph || "").includes(q));
  if (sort === "late" && isC) rows = rows.filter(p => p.ag && (p.ag[2] + p.ag[3]) > 0.5);
  if (sort === "lim" && isC) rows = rows.filter(p => p.lim > 0 && p.b >= p.lim * 0.8);
  rows.sort(sort === "n" ? (a, b) => a.n.localeCompare(b.n, "ar") : sort === "lp" ? (a, b) => (b.lp || "").localeCompare(a.lp || "") : sort === "late" ? (a, b) => (b.ag[2] + b.ag[3]) - (a.ag[2] + a.ag[3]) : (a, b) => b.b - a.b);
  const tot = rows.reduce((a, p) => a + Math.max(0, p.b), 0); const shown = rows.slice(0, S.ui[kind + "lim"] || 120);
  const chips = isC ? [["b", "الأعلى مديونية"], ["late", "متأخر +60 يوم"], ["lim", "قرّب من الحد"], ["lp", "آخر تحصيل"], ["n", "أبجدي"]] : [["b", "الأعلى رصيد"], ["lp", "آخر سداد"], ["n", "أبجدي"]];
  return `<div class="screen">${topBar(isC ? "العملاء" : "الموردين", `${all.length} ${isC ? "عميل" : "مورد"}`)}
  <div class="body" style="padding-top:4px">
    <div class="search">${ic("search", 18, "var(--mute)")}<input id="q" placeholder="ابحث بالاسم أو الموبايل" value="${esc(S.ui[key] || "")}" oninput="qInput('${key}', this.value)">${S.ui[key] ? `<button onclick="setUi('${key}','')">${ic("x", 18, "var(--mute)")}</button>` : ""}</div>
    <div class="chips">${chips.map(([k2, n]) => `<button class="chip ${sort === k2 ? "on" : ""}" onclick="setUi('${sk}','${k2}')">${n}</button>`).join("")}</div>
    <div class="sumbar"><span>${rows.length} ${isC ? "عميل" : "مورد"}</span><span>الإجمالي <b class="${isC ? "dn" : "am"}">${money(tot)}</b> ج</span></div>
    ${isC && !q && sort === "b" ? agingCard(S.d.cag) : ""}
    <div class="card">${shown.map(p => partyRow(p, kind)).join("") || `<div class="empty"><span class="big">🔍</span>مفيش نتايج</div>`}
      ${rows.length > shown.length ? `<button class="btn sec" style="margin-top:8px" onclick="S.ui['${kind}lim']=${shown.length + 200};render()">اعرض كمان</button>` : ""}</div>
  </div>${S.stack.length ? "" : nav()}</div>`;
}
function agingCard(a) {
  const t = a.reduce((x, y) => x + y, 0); if (!t) return "";
  const cols = ["#22A06B", "#DAA75A", "#E07B39", "#C2412D"]; const names = ["أقل من 30", "30-60", "60-90", "+90 يوم"];
  return `<div class="card"><h3>عمر المديونية</h3><div class="aging">${a.map((v, i) => `<span style="width:${v / t * 100}%;background:${cols[i]}"></span>`).join("")}</div>
    <div class="leg">${a.map((v, i) => `<div><i style="background:${cols[i]}"></i>${names[i]}<b>${money(v)}</b></div>`).join("")}</div></div>`;
}

function partyScreen(kind, id) {
  const isC = kind === "c"; const p = ((isC ? S.d.cust : S.d.sup) || []).find(x => x.id == id); if (!p) return scrMissing();
  const rows = stmtRows(kind, id); const per = S.ui.sper || "s"; const hasPrev = isC && S.d.ssp && (S.d.cstp || {})[id];
  const lim = p.lim > 0 ? Math.min(100, Math.round(p.b / p.lim * 100)) : 0;
  const ph = (p.ph || "").replace(/[^\d+]/g, ""); const wa = ph ? ph.replace(/^0/, "20").replace(/^\+/, "") : "";
  const msg = encodeURIComponent(`${S.d.company || ""}\n${isC ? "كشف حساب مختصر" : "رصيد حساب"} — ${p.n}\nالرصيد الحالي: ${nf.format(p.b)} ج${p.lp ? `\nآخر ${isC ? "تحصيل" : "سداد"}: ${nf.format(p.la)} ج يوم ${p.lp}` : ""}`);
  // statement grouped by month (newest first)
  const groups = []; let cur = null;
  for (const r of [...rows].reverse()) { const m = (r[0] || "").slice(0, 7) || "—"; if (!cur || cur.m !== m) { cur = { m, rows: [] }; groups.push(cur); } cur.rows.push(r); }
  const mName = m => m === "—" ? "" : `${MONTHS[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
  return `<div class="screen">${topBar(isC ? "حساب عميل" : "حساب مورد", "")}
  <div class="body" style="padding-top:4px">
    <div class="prof"><div class="nm"><span class="av">${esc(initial(p.n))}</span><div><h2>${esc(p.n)}</h2><small class="mute">${esc(p.ph || "")}${p.ad ? " · " + esc(p.ad) : ""}</small></div></div>
      <div class="bal"><div><small class="mute">${p.b < -0.5 ? "رصيد له عندنا" : "الرصيد المستحق"}</small><br><b class="${p.b > 0.5 ? (isC ? "dn" : "am") : "up"}">${money(Math.abs(p.b))} <span style="font-size:15px">ج</span></b></div>
        ${isC && p.lim > 0 ? `<div style="text-align:left"><small class="mute">حد الائتمان ${money(p.lim)}</small><div class="lim" style="width:120px"><span style="width:${lim}%;background:${lim >= 90 ? "var(--dn)" : lim >= 70 ? "var(--am)" : "var(--up)"}"></span></div><small class="mute">${lim}%</small></div>` : ""}</div>
      <div class="actions">
        ${S.d.mcol ? `<button class="act pay" onclick="payStart('${kind}', ${p.id})">${ic("receipt", 20)}${isC ? "تحصيل" : "صرف"}</button>` : ""}
        <a class="act" ${ph ? `href="tel:${esc(ph)}"` : `onclick="toast('مفيش رقم موبايل متسجل')"`}>${ic("phone", 20)}اتصال</a>
        <a class="act wa" ${wa ? `href="https://wa.me/${esc(wa)}?text=${msg}" target="_blank"` : `onclick="toast('مفيش رقم موبايل متسجل')"`}>${ic("wa", 20)}واتساب</a>
        <button class="act" onclick="shareText(decodeURIComponent('${msg}'))">${ic("share", 20)}مشاركة</button>${isC ? `<button class="act${p.lk ? " lk" : ""}" onclick="linkSheet(${p.id})">${ic("link", 20)}الرابط</button>` : ""}</div></div>
    ${(pv => pv > 0.004 ? `<div class="ban warn" onclick="open_outbox()"><span>⏳</span><div><b>${isC ? "تحصيل" : "صرف"} من الموبايل مستني البرنامج: <bdi>${money(pv)} ج</bdi></b><br>الرصيد بعده: <bdi>${money(p.b - pv)} ج</bdi></div></div>` : "")(pendFor(kind, p.id))}
    <div class="g3">
      <div class="kpi"><small>${isC ? "المبيعات" : "المشتريات"}</small><b style="font-size:15px">${money(p.s)}</b></div>
      <div class="kpi"><small>${isC ? "التحصيلات" : "المدفوع"}</small><b style="font-size:15px" class="up">${money(p.p)}</b></div>
      <div class="kpi"><small>${isC ? "القطع" : "الكميات"}</small><b style="font-size:15px">${money(p.q)}</b></div></div>
    ${isC && p.ag && p.b > 0.5 ? agingCard(p.ag) : ""}
    <div class="card"><h3>${ic("doc", 18)} كشف الحساب <span class="mute" style="font-size:11.5px;font-weight:400;margin-right:auto">${seasonOf("", kind) ? "موسم " + esc(seasonOf("", kind)) : rows.length + " حركة"}</span></h3>
      <div class="chips" style="margin:2px 0 6px">${[["s", seasonOf("", kind) ? "الموسم الحالي" : "الكل"], ["m", "الشهر ده"], ["q", "آخر 3 شهور"]].concat(hasPrev ? [["p", "موسم " + S.d.ssp[0]]] : [])
        .map(([k, n]) => `<button class="chip ${per === k ? "on" : ""}" onclick="setUi('sper','${k}')">${esc(n)}</button>`).join("")}</div>
      ${per === "p" ? `<div class="ban info" style="margin-bottom:6px">${ic("doc", 16)} أرشيف موسم ${esc(S.d.ssp[0])} — للعرض بس</div>` : ""}
      ${isC ? `<div class="chips" style="margin:2px 0 6px"><button class="chip ${S.ui.sdisc !== "n" ? "on" : ""}" onclick="setUi('sdisc','y')">بالخصم</button><button class="chip ${S.ui.sdisc === "n" ? "on" : ""}" onclick="setUi('sdisc','n')">من غير خصم</button></div>` : ""}
      ${groups.map(g => `<div class="stmt-month">${mName(g.m)}</div>${g.rows.map(r => stRow(r, kind, id, rows)).join("")}`).join("") || `<div class="empty">مفيش حركات</div>`}</div>
    <button class="btn" onclick="${isC ? `askStmt(${id})` : `shareDoc('st','${kind}',${id})`}">${ic("wa", 18)} ابعت الكشف ${isC ? "للعميل" : "للمورد"} (صورة)</button>
  </div></div>`;
}
function stRow(r, kind, pid, list) {
  const d = pd(r[0]); const withDisc = S.ui.sdisc !== "n" && r[8] > 0.004;
  const debit = r[5], credit = r[6]; const isPay = credit > 0.004 && debit <= 0.004; const down = isPay || debit < -0.004;
  const what = r[2] ? `${isPay ? "إيصال" : r[9] === "n" ? "إشعار" : "فاتورة"} ${esc(r[2])}` : ""; const qty = r[3] ? `${nf2.format(r[3])} × ${nf2.format(withDisc || !r[3] ? r[4] : debit / r[3])}` : "";
  const disc = withDisc ? `خصم ${nf2.format(r[8])}` : "";
  if (r[9] === "o") return `<div class="st open"><div class="d"><b>${ic("arrowDn", 15)}</b></div><div class="tx"><div>${esc(r[1])}</div><small>${esc(r[0] ? dLong(r[0]) : "")}</small></div><div class="vl"><b>${money(r[7])}</b><small>رصيد</small></div></div>`;
  return `<div class="st${down ? " down" : ""}" ${pid !== undefined && r[2] ? `onclick="openRow('${kind}',${pid},stmtRows('${kind}',${pid})[${(list || []).indexOf(r)}])"` : ""}><div class="d">${d ? `<b>${d.getDate()}</b><small>${MONTHS[d.getMonth()].slice(0, 3)}</small>` : `<b>—</b>`}</div>
    <div class="tx"><div>${esc(r[1])}</div><small>${[what, qty, disc].filter(Boolean).join(" · ")}</small></div>
    <div class="vl"><b class="${down ? "dn" : ""}">${money(isPay ? credit : withDisc ? debit + r[8] : debit, 0, isPay ? "−" : debit ? "+" : "")}</b><small>رصيد ${money(r[7])}</small></div></div>`;
}

function scrCheques() {
  const all = S.d.chq || []; const f = S.ui.cf || "open"; const q = norm(S.ui.chq || "");
  const isOpen = c => !["محصل", "مباع", "مرتد", "مرتد له"].includes(c[8]) && c[2] - c[3] > 0.004;
  const F = { open: isOpen, late: c => isOpen(c) && daysTo(c[10]) < 0, today: c => isOpen(c) && daysTo(c[10]) === 0, week: c => isOpen(c) && daysTo(c[10]) >= 0 && daysTo(c[10]) <= 7,
              month: c => isOpen(c) && daysTo(c[10]) >= 0 && daysTo(c[10]) <= 31, bank: c => c[8] === "في البنك", done: c => c[8] === "محصل", back: c => c[8] === "مرتد" || c[8] === "مرتد له", all: () => true };
  const cnt = k => all.filter(F[k]).length;
  let rows = all.map((c, i) => [c, i]).filter(([c]) => F[f](c) && (!q || norm([c[1], c[4], c[5], c[6], c[7], c[9], c[0]].join(" ")).includes(q)));
  rows.sort(([a], [b]) => (a[10] || "9").localeCompare(b[10] || "9")); if (f === "done" || f === "all") rows.reverse();
  const tot = rows.reduce((a, [c]) => a + c[2] - (f === "done" ? 0 : c[3]), 0);
  const chips = [["open", "المفتوحة"], ["late", "متأخرة"], ["today", "النهارده"], ["week", "الأسبوع"], ["month", "الشهر"], ["bank", "في البنك"], ["done", "اتحصلت"], ["back", "مرتدة"], ["all", "الكل"]];
  const shown = rows.slice(0, S.ui.chlim || 100);
  const cal = S.ui.cview === "cal";
  const seg = `<span class="seg"><button class="${cal ? "" : "on"}" onclick="setUi('cview','list')">قائمة</button><button class="${cal ? "on" : ""}" onclick="setUi('cview','cal')">تقويم</button></span>`;
  if (cal) return `<div class="screen">${topBar("حافظة الشيكات", `${all.length} شيك`, { right: seg })}<div class="body" style="padding-top:4px">${chqCalendar()}</div>${nav()}</div>`;
  return `<div class="screen">${topBar("حافظة الشيكات", `${all.length} شيك`, { right: seg })}
  <div class="body" style="padding-top:4px">
    <div class="search">${ic("search", 18, "var(--mute)")}<input placeholder="عميل، بنك، رقم شيك، مستفيد…" value="${esc(S.ui.chq || "")}" oninput="qInput('chq', this.value)">${S.ui.chq ? `<button onclick="setUi('chq','')">${ic("x", 18, "var(--mute)")}</button>` : ""}</div>
    <div class="chips">${chips.map(([k, n]) => { const c = cnt(k); return `<button class="chip ${f === k ? "on" : ""}" onclick="setUi('cf','${k}')">${n}${c ? `<span class="n">${c}</span>` : ""}</button>`; }).join("")}</div>
    <div class="sumbar"><span>${rows.length} شيك</span><span>الإجمالي <b>${money(tot)}</b> ج</span></div>
    ${shown.map(([c, i]) => chequeCard(c, i)).join("") || `<div class="empty"><span class="big">🧾</span>مفيش شيكات هنا</div>`}
    ${rows.length > shown.length ? `<button class="btn sec" onclick="S.ui.chlim=${shown.length + 150};render()">اعرض كمان</button>` : ""}
  </div>${nav()}</div>`;
}
function chqSheet(i) {
  const c = S.d.chq[i]; if (!c) return; const [st, col] = stamp(c);
  sheet(`<div class="row"><h2 style="font-size:18px;font-weight:800">${money(c[2])} ج</h2><span class="sp"></span><span class="tag" style="color:${col};border:1.5px solid ${col}">${esc(st)}</span></div>
    <div style="margin-top:8px">${[["العميل", c[1]], ["البنك", c[4]], ["الفرع", c[5]], ["رقم الشيك", c[6]], ["الساحب", c[7]], ["تاريخ الاستحقاق", dLong(c[10])], ["تاريخ الاستلام", c[11] ? dLong(c[11]) : ""],
      ["الحركة", c[8] || "معانا"], ["المستفيد", c[9]], ["المدفوع منه", c[3] ? nf.format(c[3]) + " ج" : ""], ["الباقي", nf.format(c[2] - c[3]) + " ج"], ["الكود", c[0]], ["ملاحظات", c[12]]]
      .filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>`).join("")}</div>`);
}

function scrStock() {
  const all = S.d.stk || []; const q = norm(S.ui.sq2 || ""); const wh = S.ui.wh || ""; const f = S.ui.sf || "";
  const whs = [...new Set(all.map(x => x[3]).filter(Boolean))];
  let rows = all.filter(x => (!wh || x[3] === wh) && (!q || norm(x[1] + " " + x[0]).includes(q)) && (!f || (f === "low" ? ["low", "out", "neg"].includes(x[6]) : x[4] > 0)));
  const val = rows.reduce((a, x) => a + (x[9] || 0), 0); const low = all.filter(x => ["low", "out", "neg"].includes(x[6])).length;
  const stc = s => s === "low" ? ["قرّب يخلص", "am"] : s === "out" ? ["خلص", "dn"] : s === "neg" ? ["بالسالب", "dn"] : s === "none" ? ["مفيش رصيد", "mu"] : ["متاح", "up"];
  const shown = rows.slice(0, S.ui.stlim || 150);
  return `<div class="screen">${topBar("الأصناف والمخزن", `${all.length} صنف`)}
  <div class="body" style="padding-top:4px">
    <div class="search">${ic("search", 18, "var(--mute)")}<input placeholder="اسم الصنف أو الكود" value="${esc(S.ui.sq2 || "")}" oninput="qInput('sq2', this.value)">${S.ui.sq2 ? `<button onclick="setUi('sq2','')">${ic("x", 18, "var(--mute)")}</button>` : ""}</div>
    <div class="chips"><button class="chip ${!wh && !f ? "on" : ""}" onclick="S.ui.wh='';S.ui.sf='';render()">الكل</button>
      <button class="chip ${f === "low" ? "on" : ""}" onclick="setUi('sf', S.ui.sf==='low'?'':'low')">ناقص${low ? `<span class="n">${low}</span>` : ""}</button>
      <button class="chip ${f === "has" ? "on" : ""}" onclick="setUi('sf', S.ui.sf==='has'?'':'has')">ليه رصيد</button>
      ${whs.map((w, i) => `<button class="chip ${wh === w ? "on" : ""}" onclick="setWh(${i})">${esc(w)}</button>`).join("")}</div>
    <div class="sumbar"><span>${rows.length} صنف</span><span>قيمة المخزون <b>${money(val)}</b> ج</span></div>
    <div class="card">${shown.map(x => { const [t, c] = stc(x[6]); return `<div class="li" onclick="stkSheet(${all.indexOf(x)})"><span class="av">${ic("box", 18)}</span>
      <div class="tx"><div>${esc(x[1])}</div><small>${esc(x[0])} · ${esc(x[3])}${x[5] ? ` · الحد ${nf.format(x[5])}` : ""}</small></div>
      <div class="vl"><b class="${c === "mu" ? "mute" : c}">${money(x[4], 1)} <span style="font-size:11px;font-weight:400">${esc(x[2])}</span></b><span class="tag ${c}">${t}</span></div></div>`; }).join("") || `<div class="empty"><span class="big">📦</span>مفيش أصناف</div>`}
      ${rows.length > shown.length ? `<button class="btn sec" style="margin-top:8px" onclick="S.ui.stlim=${shown.length + 200};render()">اعرض كمان</button>` : ""}</div>
  </div>${nav()}</div>`;
}
function setWh(i) { const whs = [...new Set((S.d.stk || []).map(x => x[3]).filter(Boolean))]; S.ui.wh = S.ui.wh === whs[i] ? "" : whs[i]; saveUi(); render(); }
function stkSheet(i) {
  const x = S.d.stk[i]; if (!x) return; const margin = x[7] ? Math.round((x[8] - x[7]) / x[7] * 100) : null;
  sheet(`<h2 style="font-size:18px;font-weight:800">${esc(x[1])}</h2><small class="mute">كود ${esc(x[0])} · ${esc(x[3])}</small><div style="margin-top:8px">
    ${[["الرصيد", `${nf2.format(x[4])} ${x[2]}`], ["الحد الأدنى", x[5] ? nf.format(x[5]) : "—"], ["سعر الشراء", nf2.format(x[7]) + " ج"], ["سعر البيع", nf2.format(x[8]) + " ج"],
       ["هامش الربح", margin === null ? "—" : margin + "%"], ["قيمة الرصيد", nf.format(x[9]) + " ج"]].map(([k, v]) => `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>`).join("")}</div>`);
}

function scrMore() {
  const k = K();
  return `<div class="screen">${topBar("المزيد", "")}
  <div class="body" style="padding-top:4px">
    <div class="tiles">${tile("open_tr()", "bank", "الخزنة والبنوك", "#0B6B53")}${tile("tab('stock')", "box", "المخزن", "#A4691A")}${tile("open_inv()", "doc", "الفواتير", "#2C5BA8")}
      ${tile("open_rep()", "chart", "التقارير", "#7A4FB5")}${tile("open_prod()", "factory", "الإنتاج", "#0E7C86")}${tile("open_alerts()", "bell", "التنبيهات", "#B4432F", k.alerts)}
      ${tile("open_settings()", "gear", "الإعدادات", "#4F625B")}${S.d.mcol || outbox().length ? tile("open_outbox()", "receipt", "سندات الموبايل", "#B45309") : ""}</div>
    <div class="card"><div class="row">${ic("cloud", 18, "var(--up)")}<div class="sp"><b style="font-size:13.5px">آخر بيانات من البرنامج</b><br><small class="mute">${esc(dLong(S.d.at))} · ${esc(clock(S.d.at))} (${ago(S.d.at)})</small></div>
      <button class="chip" onclick="pull(true)">تحديث</button></div></div>
  </div>${nav()}</div>`;
}

function scrTreasury() {
  const d = S.d; const acc = d.tr || []; const f = S.ui.tf || ""; const mv = (d.trm || []).filter(m => !f || m[2] === f).slice().reverse();
  const tin = (d.trm || []).filter(m => m[2] === "in" && m[0] >= (d.today || "").slice(0, 8) + "01").reduce((a, m) => a + m[5], 0);
  const tout = (d.trm || []).filter(m => m[2] === "out" && m[0] >= (d.today || "").slice(0, 8) + "01").reduce((a, m) => a + m[5], 0);
  return `<div class="screen">${topBar("الخزنة والبنوك", "")}
  <div class="body" style="padding-top:4px">
    <div class="prof"><small class="mute">الإجمالي</small><div class="bal" style="margin-top:2px"><b>${money(K().tr)} <span style="font-size:15px">ج</span></b></div>
      <div class="g2" style="margin-top:10px"><div><small class="mute">${ic("arrowDn", 13, "var(--up)")} داخل الشهر ده</small><br><b class="up">${money(tin)}</b></div><div><small class="mute">${ic("arrowUp", 13, "var(--dn)")} خارج الشهر ده</small><br><b class="dn">${money(tout)}</b></div></div></div>
    <div class="card"><h3>الحسابات</h3>${acc.map(a => `<div class="li"><span class="av">${ic(a[1] === "bank" ? "bank" : "wallet", 18)}</span><div class="tx"><div>${esc(a[0])}</div><small>${a[1] === "bank" ? "بنك" : a[1] === "wallet" ? "محفظة" : "خزنة"}</small></div><div class="vl"><b class="${a[2] < 0 ? "dn" : ""}">${money(a[2])}</b></div></div>`).join("") || `<div class="empty">مفيش حسابات</div>`}</div>
    <div class="chips"><button class="chip ${!f ? "on" : ""}" onclick="setUi('tf','')">كل الحركات</button><button class="chip ${f === "in" ? "on" : ""}" onclick="setUi('tf','in')">الداخل</button><button class="chip ${f === "out" ? "on" : ""}" onclick="setUi('tf','out')">الخارج</button></div>
    <div class="card"><h3>آخر الحركات</h3>${mv.slice(0, 120).map(m => `<div class="st"><div class="d">${pd(m[0]) ? `<b>${pd(m[0]).getDate()}</b><small>${MONTHS[pd(m[0]).getMonth()].slice(0, 3)}</small>` : "<b>—</b>"}</div>
      <div class="tx"><div>${esc(m[4] || m[3])}</div><small>${esc(m[1])}${m[6] ? " · " + esc(m[6]) : ""}</small></div><div class="vl"><b class="${m[2] === "in" ? "up" : "dn"}">${money(m[5], 0, m[2] === "in" ? "+" : "−")}</b><small>${esc(m[3])}</small></div></div>`).join("") || `<div class="empty">مفيش حركات</div>`}</div>
  </div></div>`;
}

function scrInvoices() {
  const t = S.ui.it || "s"; const q = norm(S.ui.iq || "");
  const chips = [["s", "فواتير المبيعات"], ["p", "فواتير المشتريات"], ["rc", "سندات القبض"], ["rs", "سندات الصرف"]];
  const head = `<div class="chips">${chips.map(([k, n]) => `<button class="chip ${t === k ? "on" : ""}" onclick="setUi('it','${k}')">${n}</button>`).join("")}</div>`;
  if (t === "rc" || t === "rs") {
    const kind = t === "rc" ? "c" : "s"; const parties = kind === "c" ? S.d.cust : S.d.sup; const pn = id => ((parties || []).find(x => x.id == id) || {}).n || "";
    const rows = (S.d.rcp || []).map((r, i) => [r, i]).filter(([r]) => r[0] === kind && (!q || norm(pn(r[1]) + " " + r[2]).includes(q)));
    const tot = rows.reduce((a, [r]) => a + r[5], 0);
    return `<div class="screen">${topBar("الفواتير والسندات", "")}<div class="body" style="padding-top:4px">${head}
      <div class="search">${ic("search", 18, "var(--mute)")}<input placeholder="${kind === "c" ? "عميل" : "مورد"} أو رقم السند" value="${esc(S.ui.iq || "")}" oninput="qInput('iq', this.value)"></div>
      <div class="sumbar"><span>${rows.length} سند</span><span>الإجمالي <b class="${kind === "c" ? "up" : "dn"}">${money(tot)}</b> ج</span></div>
      <div class="card">${rows.slice(0, 250).map(([r, i]) => `<div class="li" onclick="open_rcp(${i})"><span class="av">${ic("receipt", 18)}</span>
        <div class="tx"><div>${esc(pn(r[1]))}</div><small>${kind === "c" ? "سند قبض" : "سند صرف"} ${esc(r[2])} · ${esc(dShort(r[3]))} · ${esc(r[4])}</small></div>
        <div class="vl"><b class="${kind === "c" ? "up" : "dn"}">${money(r[5])}</b></div></div>`).join("") || `<div class="empty">مفيش سندات</div>`}</div></div></div>`;
  }
  const all = (t === "s" ? S.d.sinv : S.d.pinv) || [];
  const rows = all.filter(r => !q || norm(r[2] + " " + r[0]).includes(q)); const tot = rows.reduce((a, r) => a + r[3], 0);
  return `<div class="screen">${topBar("الفواتير والسندات", "")}
  <div class="body" style="padding-top:4px">${head}
    <div class="search">${ic("search", 18, "var(--mute)")}<input placeholder="${t === "s" ? "عميل" : "مورد"} أو رقم فاتورة" value="${esc(S.ui.iq || "")}" oninput="qInput('iq', this.value)"></div>
    <div class="sumbar"><span>${rows.length} فاتورة</span><span>الإجمالي <b>${money(tot)}</b> ج</span></div>
    <div class="card">${rows.slice(0, 200).map(r => { const ret = /^P?R/.test(r[0]); return `<div class="li" onclick="open_invd('${t}','${esc(r[5])}|${esc(r[0])}')"><span class="av" style="${ret ? "background:var(--dnbg);color:var(--dn)" : ""}">${ic(ret ? "refresh" : t === "s" ? "doc" : "cart", 18)}</span>
      <div class="tx"><div>${esc(r[2])}</div><small>${ret ? "مرتجع" : "فاتورة"} ${esc(r[0])} · ${esc(dShort(r[1]))}${r[4] ? ` · ${nf2.format(Math.abs(r[4]))} ${t === "s" ? "قطعة" : "وحدة"}` : ""}</small></div>
      <div class="vl"><b class="${ret ? "dn" : ""}">${money(r[3])}</b></div></div>`; }).join("") || `<div class="empty">مفيش فواتير</div>`}</div>
  </div></div>`;
}

/* one search for everything (owner 2026-12-02): customers, suppliers, invoices, vouchers, cheques, items */
function scrSearch() {
  const raw = S.ui.gq || ""; const q = norm(raw); const d = S.d; const lim = 8; let html = "";
  const sec = (title, items) => items.length ? `<div class="card"><h3>${title} <span class="mute" style="font-size:11.5px;font-weight:400;margin-right:auto">${items.length > lim ? lim + " من " + items.length : items.length}</span></h3>${items.slice(0, lim).join("")}</div>` : "";
  if (q.length >= 1) {
    const cu = (d.cust || []).filter(x => norm(x.n + " " + (x.ph || "")).includes(q)).map(x => partyRow(x, "c"));
    const su = (d.sup || []).filter(x => norm(x.n + " " + (x.ph || "")).includes(q)).map(x => partyRow(x, "s"));
    const iv = [...(d.sinv || []).map(r => ["s", r]), ...(d.pinv || []).map(r => ["p", r])].filter(([, r]) => norm(r[0] + " " + r[2]).includes(q))
      .map(([t, r]) => `<div class="li" onclick="open_invd('${t}','${esc(r[5])}|${esc(r[0])}')"><span class="av">${ic(t === "s" ? "doc" : "cart", 18)}</span><div class="tx"><div>${t === "s" ? "فاتورة" : "مشتريات"} ${esc(r[0])} — ${esc(r[2])}</div><small>${esc(dShort(r[1]))}</small></div><div class="vl"><b>${money(r[3])}</b></div></div>`);
    const pn = (k, id) => (((k === "c" ? d.cust : d.sup) || []).find(x => x.id == id) || {}).n || "";
    const rc = (d.rcp || []).map((r, i) => [r, i]).filter(([r]) => norm(r[2] + " " + pn(r[0], r[1]) + " " + r[7]).includes(q))
      .map(([r, i]) => `<div class="li" onclick="open_rcp(${i})"><span class="av">${ic("receipt", 18)}</span><div class="tx"><div>${r[0] === "c" ? "سند قبض" : "سند صرف"} ${esc(r[2])} — ${esc(pn(r[0], r[1]))}</div><small>${esc(dShort(r[3]))} · ${esc(r[4])}</small></div><div class="vl"><b>${money(r[5])}</b></div></div>`);
    const ch = (d.chq || []).map((c, i) => [c, i]).filter(([c]) => norm([c[0], c[1], c[4], c[6], c[7], c[9]].join(" ")).includes(q))
      .map(([c, i]) => `<div class="li" onclick="chqSheet(${i})"><span class="av" style="background:${bankColor(c[4])}22;color:${bankColor(c[4])}">${ic("bank", 18)}</span><div class="tx"><div>${esc(c[1])}</div><small>${esc(c[4] || "")} ${esc(c[6] || "")} · ${esc(dShort(c[10]))}</small></div><div class="vl"><b>${money(c[2])}</b></div></div>`);
    const it = (d.stk || []).map((x, i) => [x, i]).filter(([x]) => norm(x[1] + " " + x[0]).includes(q))
      .map(([x, i]) => `<div class="li" onclick="stkSheet(${i})"><span class="av">${ic("box", 18)}</span><div class="tx"><div>${esc(x[1])}</div><small>${esc(x[0])} · ${esc(x[3])}</small></div><div class="vl"><b>${money(x[4], 1)}</b></div></div>`);
    html = sec("العملاء", cu) + sec("الموردين", su) + sec("الفواتير", iv) + sec("السندات", rc) + sec("الشيكات", ch) + sec("الأصناف", it);
    if (!html) html = `<div class="empty"><span class="big">🔎</span>مفيش نتايج لـ «${esc(raw)}»</div>`;
  } else html = `<div class="empty" style="padding:30px 10px">اكتب اسم عميل أو مورد، رقم فاتورة أو سند، رقم شيك أو اسم صنف</div>`;
  return `<div class="screen">${topBar("بحث", "")}<div class="body" style="padding-top:4px">
    <div class="search">${ic("search", 18, "var(--mute)")}<input id="gq" placeholder="ابحث في كل حاجة…" value="${esc(raw)}" oninput="qInput('gq', this.value)">${raw ? `<button onclick="setUi('gq','')">${ic("x", 18, "var(--mute)")}</button>` : ""}</div>
    ${html}</div></div>`;
}

/* cheques by due day (owner 2026-12-02): month grid, what we receive (green) and what we pay (red) */
function chqCalendar() {
  const all = (S.d.chq || []).map((c, i) => [c, i]).filter(([c]) => !["محصل", "مرتد", "مرتد له"].includes(c[8]) && c[2] - c[3] > 0.004 && c[10]);
  const co = norm(S.d.company || "~"); const ours = c => norm(c[1]) === co || norm(c[7]) === co;           // cheques from our own cheque book
  const today = S.d.today || new Date().toISOString().slice(0, 10);
  const ym = S.ui.cym || today.slice(0, 7); const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)); const days = new Date(Date.UTC(y, m, 0)).getUTCDate(); const lead = (first.getUTCDay() + 1) % 7;   // week starts Saturday
  const by = {}; all.forEach(([c, i]) => { if (c[10].slice(0, 7) !== ym) return; (by[c[10]] = by[c[10]] || []).push([c, i]); });
  const sel = S.ui.cday && S.ui.cday.slice(0, 7) === ym ? S.ui.cday : "";
  const inM = all.filter(([c]) => c[10].slice(0, 7) === ym); const rin = inM.filter(([c]) => !ours(c) && c[8] !== "مباع").reduce((a, [c]) => a + c[2] - c[3], 0);
  const rout = inM.filter(([c]) => ours(c)).reduce((a, [c]) => a + c[2] - c[3], 0);
  const shift = k => { const dt = new Date(Date.UTC(y, m - 1 + k, 1)); return dt.toISOString().slice(0, 7); };
  let cells = ""; for (let i = 0; i < lead; i++) cells += `<span></span>`;
  for (let dd = 1; dd <= days; dd++) {
    const key = `${ym}-${String(dd).padStart(2, "0")}`; const l = by[key] || []; const a = l.filter(([c]) => !ours(c)).length, b = l.filter(([c]) => ours(c)).length;
    cells += `<button class="cd ${key === today ? "td" : ""} ${key === sel ? "sl" : ""} ${key < today && l.length ? "late" : ""}" onclick="setUi('cday','${key}')"><b>${dd}</b>${a ? `<i class="in">${a}</i>` : ""}${b ? `<i class="out">${b}</i>` : ""}</button>`;
  }
  const list = sel ? (by[sel] || []) : [];
  return `<div class="card"><div class="calh"><button class="ibtn2" onclick="setUi('cym','${shift(-1)}')">${ic("back", 18)}</button><b>${MONTHS[m - 1]} ${y}</b><button class="ibtn2" onclick="setUi('cym','${shift(1)}')" style="transform:scaleX(-1)">${ic("back", 18)}</button></div>
    <div class="calw">${["سبت", "حد", "اتنين", "تلات", "أربع", "خميس", "جمعة"].map(x => `<span>${x}</span>`).join("")}</div><div class="cal">${cells}</div>
    <div class="legend" style="margin-top:8px"><span><i style="background:var(--up)"></i>لينا ${money(rin)} ج</span><span><i style="background:var(--dn)"></i>علينا ${money(rout)} ج</span></div></div>
    ${sel ? `<div class="card"><h3>${esc(dLong(sel))} <span class="mute" style="font-size:11.5px;font-weight:400;margin-right:auto">${list.length} شيك</span></h3>${list.map(([c, i]) => `<div class="li" onclick="chqSheet(${i})"><span class="av" style="background:${ours(c) ? "var(--dnbg)" : bankColor(c[4]) + "22"};color:${ours(c) ? "var(--dn)" : bankColor(c[4])}">${ic("bank", 18)}</span><div class="tx"><div>${esc(ours(c) ? "لـ " + c[9] : c[1])}</div><small>${esc(c[4] || "")} · ${esc(c[8] || "معانا")}</small></div><div class="vl"><b class="${ours(c) ? "dn" : "up"}">${money(c[2] - c[3])}</b></div></div>`).join("") || `<div class="empty" style="padding:12px">مفيش شيكات اليوم ده</div>`}</div>` : ""}`;
}

/* statement period / previous season (owner 2026-12-02) */
/* balance before discount on every line (r[11], sent by the program from V3.3.3; older program -> worked out here) */
function withGross(rows) {
  if (!rows.length || rows[rows.length - 1][11] !== undefined) return rows;
  let off = 0; return rows.map(r => { if (r[9] !== "o") off += +r[8] || 0; const x = r.slice(); x[10] = x[10] || 0; x[11] = (+r[7] || 0) + off; return x; });
}
const _wg = new WeakMap();
function grossRows(rows) { if (!_wg.has(rows)) _wg.set(rows, withGross(rows)); return _wg.get(rows); }
function stmtRows(kind, id) {
  const per = S.ui.sper || "s"; const isC = kind === "c";
  if (per === "p" && isC) return grossRows(((S.d.cstp || {})[id]) || []);
  const rows = grossRows(((isC ? S.d.cst : S.d.sst) || {})[id] || []); if (per === "s") return rows;
  const today = S.d.today || new Date().toISOString().slice(0, 10); const from = per === "m" ? today.slice(0, 8) + "01" : (() => { const d = new Date(today); d.setMonth(d.getMonth() - 3); return d.toISOString().slice(0, 10); })();
  const before = rows.filter(r => r[9] === "o" || (r[0] && r[0] < from)); const after = rows.filter(r => r[9] !== "o" && (!r[0] || r[0] >= from));
  const lb = before.length ? before[before.length - 1] : null;
  return [[from, "رصيد أول الفترة", "", 0, 0, 0, 0, lb ? lb[7] : 0, 0, "o", 0, lb ? lb[11] : 0], ...after];
}

/* one invoice in full (owner 2026-12-01): lines, before / after discount, paid, previous and current balance */
function invDetail(t, key) {
  const v = ((t === "s" ? S.d.sid : S.d.pid) || {})[key]; if (!v) return scrMissing();
  const [pid, no, d, lines, prev, cur, pays, lpd, lpa] = v; const isS = t === "s"; const p = ((isS ? S.d.cust : S.d.sup) || []).find(x => x.id == pid) || {};
  const ret = /^P?R/.test(no); const sg = ret ? -1 : 1;
  const gross = lines.reduce((a, l) => a + (l[6] + l[5]), 0) * sg, disc = lines.reduce((a, l) => a + l[5], 0) * sg, net = gross - disc, paid = pays.reduce((a, x) => a + x[1], 0);
  const title = `${ret ? "مرتجع" : isS ? "فاتورة مبيعات" : "فاتورة مشتريات"} ${no}`;
  return `<div class="screen">${topBar(title, `${esc(p.n || "")} · ${esc(dLong(d))}`)}
  <div class="body" style="padding-top:4px">
    <div class="card"><table class="tbl"><tr><th>الصنف</th><th>كمية</th><th>سعر</th>${isS ? "<th>خصم</th>" : ""}<th>إجمالي</th></tr>
      ${lines.map(l => `<tr><td>${esc(l[0])}${l[1] ? `<small> ${esc(l[1])}</small>` : ""}</td><td>${l[2] ? nf2.format(Math.abs(l[2])) : "—"}</td><td>${l[2] ? nf2.format(l[3]) : "—"}</td>${isS ? `<td>${l[5] ? nf2.format(Math.abs(l[5])) : "—"}</td>` : ""}<td class="n">${nf2.format(Math.abs(l[6]))}</td></tr>`).join("")}</table></div>
    <div class="card">${disc ? `<div class="kv"><span>الإجمالي قبل الخصم</span><b>${money(gross, 1)}</b></div><div class="kv"><span>الخصم</span><b class="dn">(${money(disc, 1)})</b></div><div class="kv"><span>الصافي</span><b>${money(net, 1)}</b></div>`
      : `<div class="kv"><span>إجمالي ${ret ? "المرتجع" : "الفاتورة"}</span><b>${money(net, 1)}</b></div>`}
      ${pays.map(x => `<div class="kv"><span>المدفوع (${esc(payTxt(x))})</span><b class="up">(${money(x[1], 1)})</b></div>`).join("")}
      <div class="kv"><span>الرصيد السابق</span><b>${money(prev, 1)}</b></div><div class="kv tb"><span>الرصيد الحالي</span><b class="${cur > 0 ? (isS ? "dn" : "am") : "up"}">${money(cur, 1)}</b></div>
      ${isS && !pays.length && lpa ? `<small class="mute">آخر دفعة: ${nf.format(lpa)} ج بتاريخ ${esc(lpd)}</small>` : ""}</div>
    <button class="btn" onclick="shareDoc('inv','${t}','${esc(key)}')">${ic("wa", 18)} ابعت${isS ? "ها للعميل" : ""} (صورة)</button>
  </div></div>`;
}
const payTxt = x => [x[0], x[2], x[3] ? "رقم " + x[3] : "", x[4] ? "استحقاق " + x[4] : ""].filter(Boolean).join(" · ");
function rcpDetail(i) {
  const r = (S.d.rcp || [])[i]; if (!r) return scrMissing();
  const isC = r[0] === "c"; const p = ((isC ? S.d.cust : S.d.sup) || []).find(x => x.id == r[1]) || {};
  return `<div class="screen">${topBar(`${isC ? "سند قبض" : "سند صرف"} ${r[2]}`, `${esc(p.n || "")} · ${esc(dLong(r[3]))}`)}
  <div class="body" style="padding-top:4px">
    <div class="card" style="text-align:center;padding:18px"><small class="mute">المبلغ</small><div class="bigamt ${isC ? "up" : "dn"}">${money(r[5], 1)} <span style="font-size:16px">ج</span></div></div>
    <div class="card">${[["طريقة الدفع", r[4]], ["البنك / الحساب", r[6]], [r[4] === "شيك بنكي" ? "رقم الشيك" : "المرجع", r[7]], ["الاستحقاق", r[8]], ["البيان", r[9]], ["مع فاتورة", r[10]]]
      .filter(([, v]) => v).map(([k, v]) => `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>`).join("")}
      <div class="kv"><span>الرصيد قبل</span><b>${money(r[11], 1)}</b></div><div class="kv tb"><span>الرصيد بعد</span><b class="${r[12] > 0 ? (isC ? "dn" : "am") : "up"}">${money(r[12], 1)}</b></div>
      ${r[14] ? `<small class="mute">الدفعة اللي قبلها: ${nf.format(r[14])} ج بتاريخ ${esc(r[13])}</small>` : ""}</div>
    <button class="btn" onclick="shareDoc('rcp','',${i})">${ic("wa", 18)} ابعته (صورة)</button>
  </div></div>`;
}

function scrReports() {
  const d = S.d; const y = (d.today || "").slice(0, 4); const ms = seriesMonths(d.dsal, 12), mp = seriesMonths(d.dpur, 12);
  const yS = ms.filter(m => m.k.startsWith(y)).reduce((a, m) => a + m.a, 0), yC = ms.filter(m => m.k.startsWith(y)).reduce((a, m) => a + m.b, 0);
  const yP = mp.filter(m => m.k.startsWith(y)).reduce((a, m) => a + m.a, 0);
  const best = [...ms].sort((a, b) => b.a - a.a)[0];
  const topC = [...(d.cust || [])].sort((a, b) => b.s - a.s).slice(0, 8);
  return `<div class="screen">${topBar("التقارير", `سنة ${esc(y)}`)}
  <div class="body" style="padding-top:4px">
    <div class="g3"><div class="kpi"><small>مبيعات السنة</small><b style="font-size:15px">${money(yS)}</b></div><div class="kpi"><small>تحصيل السنة</small><b style="font-size:15px" class="up">${money(yC)}</b></div>
      <div class="kpi"><small>مشتريات السنة</small><b style="font-size:15px" class="am">${money(yP)}</b></div></div>
    <div class="card"><h3>المبيعات والتحصيل — آخر 12 شهر</h3>${bars(ms)}<div class="legend"><span><i style="background:#0B6B53"></i>المبيعات</span><span><i style="background:#DAA75A"></i>التحصيل</span></div>
      ${best && best.a ? `<small class="mute">أعلى شهر: ${MONTHS[+best.k.slice(5, 7) - 1]} بمبيعات ${money(best.a)} ج</small>` : ""}</div>
    <div class="card"><h3>المشتريات والمدفوع للموردين</h3>${bars(mp, { c1: "#A4691A", c2: "#2C5BA8" })}<div class="legend"><span><i style="background:#A4691A"></i>المشتريات</span><span><i style="background:#2C5BA8"></i>المدفوع</span></div></div>
    <div class="card"><h3>تفاصيل الشهور</h3>${[...ms].reverse().filter(m => m.a || m.b).map(m => `<div class="kv"><span>${MONTHS[+m.k.slice(5, 7) - 1]} ${m.k.slice(0, 4)}</span><span>${money(m.a)} <small class="up">/ ${money(m.b)}</small></span></div>`).join("") || `<div class="empty">مفيش بيانات</div>`}</div>
    ${agingCard(d.cag || [0, 0, 0, 0])}
    <div class="card"><h3>أكبر العملاء (مبيعات)</h3>${topC.map((c, i) => `<div class="li" onclick="open_cust(${c.id})"><span class="av">${i + 1}</span><div class="tx"><div>${esc(c.n)}</div><small>رصيد ${nf.format(c.b)} ج</small></div><div class="vl"><b>${money(c.s)}</b></div></div>`).join("")}</div>
  </div></div>`;
}

function scrProduction() {
  const k = S.d.prk || {}; const st = { open: ["قيد التشغيل", "am"], done: ["مكتمل", "up"], cancelled: ["ملغي", "mu"] };
  return `<div class="screen">${topBar("الإنتاج", "أوامر الشغل")}
  <div class="body" style="padding-top:4px">
    <div class="g2"><div class="kpi"><small>أوامر شغالة</small><b>${money(k.open)}</b><i>${money(k.open_pieces)} قطعة متوقعة</i></div><div class="kpi"><small>تكلفة الشغال</small><b>${money(k.open_cost)}</b><i>ج</i></div>
      <div class="kpi"><small>اتقفل النهارده</small><b>${money(k.done_month)}</b><i>${money(k.done_pieces)} قطعة</i></div></div>
    <div class="card"><h3>الأوامر</h3>${(S.d.pro || []).map(o => { const [t, c] = st[o[3]] || [o[3], "mu"]; return `<div class="li"><span class="av">${ic("factory", 18)}</span><div class="tx"><div>${esc(o[1] || "أمر " + o[0])}</div><small>رقم ${esc(o[0])} · ${esc(dShort(o[2]))} · ${money(o[4])} قطعة</small></div>
      <div class="vl"><span class="tag ${c}">${t}</span><small style="display:block">${money(o[5])} ج</small></div></div>`; }).join("") || `<div class="empty"><span class="big">🏭</span>مفيش أوامر شغل</div>`}</div>
  </div></div>`;
}

function scrAlerts() {
  const k = K(); const sevc = { high: "dn", mid: "am", low: "bl" };
  const lateCard = k.late.length ? `<div class="card"><h3><span class="tag dn">مهم</span> شيكات متأخرة (${k.late.length})</h3>${k.late.slice(0, 10).map(c => `<div class="li" onclick="chqSheet(${S.d.chq.indexOf(c)})"><span class="av" style="background:var(--dnbg);color:var(--dn)">${ic("cheque", 18)}</span><div class="tx"><div>${esc(c[1])}</div><small>${esc(c[4])} · متأخر ${nDays(-daysTo(c[10]))}</small></div><div class="vl"><b class="dn">${money(c[2] - c[3])}</b></div></div>`).join("")}</div>` : "";
  return `<div class="screen">${topBar("التنبيهات", "")}
  <div class="body" style="padding-top:4px">${lateCard}
    ${(S.d.alr || []).filter(a => a.n).map(a => `<div class="card"><h3><span class="tag ${sevc[a.s] || "mu"}">${a.s === "high" ? "مهم" : a.s === "mid" ? "متابعة" : "معلومة"}</span> ${esc(a.t)} (${a.n})</h3>
      ${a.r.map(r => `<div class="li"><div class="tx"><div>${esc(r[0])}</div><small>${esc(r.slice(1).filter(Boolean).join(" · "))}</small></div></div>`).join("")}${a.n > a.r.length ? `<small class="mute">و ${a.n - a.r.length} كمان على البرنامج</small>` : ""}</div>`).join("")}
    ${!lateCard && !(S.d.alr || []).some(a => a.n) ? `<div class="empty"><span class="big">✅</span>مفيش تنبيهات — كله تمام</div>` : ""}
  </div></div>`;
}

function scrSettings() {
  const pin = !!ls.get(LS.pin); const pm = ls.get(LS.push, ""); const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const modes = [["each", "كل تحديث"], ["hour", "ملخص كل ساعة"], ["day", "مرة في اليوم"]];
  return `<div class="screen">${topBar("الإعدادات", "")}
  <div class="body" style="padding-top:4px">
    <div class="card"><div class="row">${ic("bell", 18)}<div class="sp"><b style="font-size:14px">إشعار لما تحصل تحديثات</b><br><small class="mute">يوصلك إشعار حتى والتطبيق مقفول لما يتسجّل جديد على البرنامج (فواتير، تحصيلات، شيكات)</small></div>
      <button class="switch ${pm ? "on" : ""}" onclick="${pm ? "pushOff()" : "pushOn('each')"}"></button></div>
      ${pm ? `<div class="chips" style="margin-top:10px">${modes.map(([k, n]) => `<button class="chip ${pm === k ? "on" : ""}" onclick="pushOn('${k}')">${n}</button>`).join("")}</div>
        <small class="mute" style="display:block;margin-top:10px">ابعتلي إشعار عن:</small>
        <div class="chips" style="margin-top:6px;flex-wrap:wrap">${PTYPES.map(([k, n]) => `<button class="chip ${ls.get(LS.ptypes, "inv,col,chq,pur,low").split(",").includes(k) ? "on" : ""}" onclick="togType('${k}')">${ls.get(LS.ptypes, "inv,col,chq,pur,low").split(",").includes(k) ? "✓ " : ""}${n}</button>`).join("")}</div>` : ""}
      ${ios && !standalone ? `<div class="ban info" style="margin-top:10px">على آيفون: الإشعارات بتشتغل بس لو التطبيق متثبّت على الشاشة الرئيسية (زرار المشاركة ← Add to Home Screen) وتفتحه من هناك.</div>` : ""}</div>
    <div class="card"><h3>${ic("grid", 18)} الشركات على الموبايل ده</h3>
      ${companies().map(x => `<div class="li" onclick="switchTo('${x.b}')"><span class="av">${esc(initial(x.n || "ش"))}</span><div class="tx"><div>${esc(x.n || "شركة")}</div><small>${x.b === S.cfg.b ? "المفتوحة دلوقتي" : "دوس للتنقّل"}</small></div>${x.b === S.cfg.b ? `<span class="tag up">✓</span>` : ""}</div>`).join("")}
      <button class="btn sec" style="margin-top:8px" onclick="addCompany()">＋ إضافة شركة تانية</button></div>
    <div class="card"><h3>${ic("link", 18)} الربط بالبرنامج</h3>
      <div class="kv"><span>الشركة</span><span>${esc(S.d ? S.d.company : "—")}</span></div><div class="kv"><span>آخر بيانات من البرنامج</span><span>${S.d ? esc(dShort(S.d.at)) + " " + esc(clock(S.d.at)) : "—"}</span></div>
      <div class="kv"><span>آخر تحديث على الموبايل</span><span>${S.got ? esc(clock(S.got)) + " · " + ago(S.got) : "—"}</span></div>
      <button class="btn sec" style="margin-top:8px" onclick="pull(true)">${ic("refresh", 18)} حدّث دلوقتي</button></div>
    <div class="card"><div class="row">${ic("lock", 18)}<div class="sp"><b style="font-size:14px">قفل بالرقم السري</b><br><small class="mute">التطبيق يطلب رقم من 4 أرقام كل ما يتفتح</small></div>
      <button class="switch ${pin ? "on" : ""}" onclick="${pin ? "pinOff()" : "pinSetup()"}"></button></div></div>
    <div class="card"><h3>${ic("alert", 18)} فصل الموبايل</h3><small class="mute">بيمسح البيانات والربط من الموبايل ده. علشان ترجع تربطه امسح الكود من البرنامج تاني.</small>
      <button class="btn red" style="margin-top:8px" onclick="unlink()">فصل الموبايل ده</button></div>
    <div class="empty" style="padding:10px">TEKZAH متابعة · إصدار ${VERSION}<br>البيانات مشفّرة على الموبايل — للمشاهدة بس</div>
  </div></div>`;
}
function scrMissing() { return `<div class="screen">${topBar("", "")}<div class="empty"><span class="big">🤷</span>مش لاقيه في آخر بيانات</div></div>`; }

function scrPair(msg) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent); const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return `<div class="pair"><img class="logo" src="tz-icon-192.png" alt=""><h1>TEKZAH متابعة</h1>
    <p>تابع خزنتك وعملاءك وشيكاتك ومخزنك من الموبايل — حتى من غير إنترنت.</p>
    ${msg ? `<div class="ban err">${ic("alert", 18)} ${esc(msg)}</div>` : ""}
    <div class="steps"><div><b>1</b><span>على البرنامج في الكمبيوتر: القائمة › <b style="all:unset;font-weight:800">«📱 تطبيق الموبايل»</b></span></div>
      <div><b>2</b><span>افتح كاميرا الموبايل ووجّهها على الكود اللي ظاهر، ودوس على اللينك</span></div>
      <div><b>3</b><span>${ios ? "من Safari دوس زرار المشاركة ⎋ وبعدين «Add to Home Screen»" : "من القائمة ⋮ اختار «تثبيت التطبيق» أو «Add to Home screen»"}</span></div></div>
    <div class="card"><small class="mute">أو الصق اللينك اللي اتبعتلك من البرنامج:</small><input class="field" id="paste" placeholder="https://…#…" style="margin-top:6px">
      <button class="btn" style="margin-top:8px" onclick="pasteLink()">ربط</button></div>
    ${standalone ? "" : `<small class="mute" style="text-align:center">بعد الربط ثبّت التطبيق على الشاشة الرئيسية علشان يفتح زي أي تطبيق.</small>`}
    ${profs().length ? `<button class="btn sec" onclick="switchTo(profs()[profs().length - 1].b)">رجوع للشركة اللي كانت مفتوحة</button>` : ""}</div>`;
}

/* ================================================================= router */
const ROUTES = { home: scrHome, cust: () => listScreen("c"), sup: () => listScreen("s"), chq: scrCheques, stock: scrStock, more: scrMore };
let _view = null;
function current() { return S.stack.length ? S.stack[S.stack.length - 1] : null; }
function render() {
  const app = $("#app"); if (!app) return;
  if (S.locked) { topColor(true); app.innerHTML = lockScreen(); return; }
  if (!S.cfg) { topColor(false); app.innerHTML = dev() ? scrWait() : scrPair(S.pairMsg); return; }
  if (!S.d) {
    topColor(false);
    app.innerHTML = S.loading ? `<div class="pair"><img class="logo" src="tz-icon-192.png"><h1>بيجيب بياناتك…</h1><div class="spin" style="margin:0 auto;border-color:var(--line);border-top-color:var(--gold)"></div></div>`
      : S.err === "nodata" ? `<div class="pair"><img class="logo" src="tz-icon-192.png"><h1>مستني أول بيانات</h1><p>البرنامج لسه مرفعش البيانات. اتأكد إن البرنامج مفتوح على الكمبيوتر الرئيسي ومتوصل بالإنترنت، وبعدين دوس تحديث.</p><button class="btn" onclick="pull(true)">${ic("refresh", 18)} تحديث</button><button class="btn sec" onclick="unlink()">ربط بكود تاني</button></div>`
      : S.err === "key" ? (dev() ? scrWait() : scrPair("الكود ده اتغيّر على البرنامج — امسح الكود الجديد"))
      : `<div class="pair"><img class="logo" src="tz-icon-192.png"><h1>مفيش إنترنت</h1><p>أول مرة لازم يكون فيه إنترنت علشان يجيب البيانات. بعد كده بيشتغل من غير نت.</p><button class="btn" onclick="pull(true)">${ic("refresh", 18)} حاول تاني</button></div>`;
    return;
  }
  const c = current(); const y = app.scrollTop;
  topColor(!c && S.tab === "home" && !S.locked);
  try { app.innerHTML = c ? c.fn() : (ROUTES[S.tab] || scrHome)(); }
  catch (e) { console.error(e); app.innerHTML = `<div class="pair"><h1>حصلت مشكلة في العرض</h1><p class="mute">${esc(e.message)}</p><button class="btn" onclick="S.stack=[];tab('home')">الرئيسية</button></div>`; }
  app.scrollTop = _view === (c ? c.key : S.tab) ? y : 0;
  motion(c ? c.key : S.tab);
  _view = c ? c.key : S.tab;
}
/* iPhone draws the status bar area from the page colour: dark green above the green header, light above the light screens (no white haze) */
function topColor(dark) {
  /* 1.2.3: the page itself is always the light colour (a gradient on the page repeated further down = a dark block under short screens,
     and its dark colour showed when the screen was pulled past the bottom). Above the green header a dark block (#app::before, class dtop)
     fills what the iPhone shows when the home screen is pulled down. */
  const col = dark ? "#042C25" : getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#F3F6F5";
  document.documentElement.style.background = dark ? "#042C25" : ""; document.body.style.background = dark ? "#042C25" : "";      /* iOS 26 tints the status bar from the page colour */
  document.body.classList.toggle("dtop", !!dark);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", col);
}
function refreshTopState() { const b = document.querySelector(".top .ibtn:last-child"); if (b) b.classList.toggle("spinning", S.loading); }
function tab(k) { S.stack = []; S.tab = k; history.replaceState({ d: 0 }, ""); render(); }
function push(key, fn) { S.stack.push({ key, fn }); history.pushState({ d: S.stack.length }, ""); render(); }
function goBack() { if (S.stack.length) history.back(); }
window.addEventListener("popstate", () => { if (closeSheet()) { history.pushState({ d: S.stack.length }, ""); return; } if (S.stack.length) { S.stack.pop(); render(); } });
const open_cust = id => push("c" + id, () => partyScreen("c", id));
const open_sup = id => push("s" + id, () => partyScreen("s", id));
const open_sups = () => tab("sup");               /* suppliers are a tab now (owner 2026-12-04) */
const open_tr = () => push("tr", scrTreasury);
const open_inv = () => push("inv", scrInvoices);
const open_search = () => { push("search", scrSearch); setTimeout(() => { const i = $("#gq"); if (i) i.focus(); }, 60); };
const open_invd = (t, key) => push("iv" + t + key, () => invDetail(t, key));
const open_rcp = i => push("rc" + i, () => rcpDetail(i));
function openRow(kind, pid, r) {          // a statement line -> its invoice / voucher
  if (r[9] === "i" && r[2]) { const k = `${pid}|${r[2]}`; if (((kind === "c" ? S.d.sid : S.d.pid) || {})[k]) return open_invd(kind === "c" ? "s" : "p", k); }
  if (r[9] === "p") { const i = (S.d.rcp || []).findIndex(x => x[0] === kind && x[1] == pid && (x[2] === r[2] || false) && x[3] === r[0]); if (i >= 0) return open_rcp(i); }
  toast("التفاصيل دي على البرنامج بس");
}
const open_rep = () => push("rep", scrReports);
const open_prod = () => push("prod", scrProduction);
const open_alerts = () => push("alr", scrAlerts);
const open_settings = () => push("set", scrSettings);
function setUi(k, v) { S.ui[k] = v; if (k === "cs" || k === "ss") { S.ui.clim = S.ui.slim = 0; } saveUi(); render(); }
let _qt = null;
function qInput(k, v) {
  S.ui[k] = v; clearTimeout(_qt);
  _qt = setTimeout(() => { const el = document.activeElement; const pos = el && el.selectionStart; render(); const inp = document.querySelector(".search input"); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (e) {} } }, 180);
}

/* ================================================================= sheet, toast, share */
function sheet(html) {
  closeSheet(true); const v = document.createElement("div"); v.className = "veil"; const s = document.createElement("div"); s.className = "sheet";
  s.innerHTML = `<div class="grab"></div>${html}<button class="btn sec" style="margin-top:14px" onclick="closeSheet()">إغلاق</button>`;
  v.onclick = () => closeSheet(); document.body.append(v, s); requestAnimationFrame(() => { v.classList.add("on"); s.classList.add("on"); });
}
function closeSheet(now) {
  const v = $(".veil"), s = $(".sheet"); if (!s) return false;
  v.classList.remove("on"); s.classList.remove("on"); setTimeout(() => { v.remove(); s.remove(); }, now ? 0 : 250); return true;
}
let _tt = null;
function toast(t) { let el = $(".toast"); if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.append(el); } el.textContent = t; el.classList.add("on"); clearTimeout(_tt); _tt = setTimeout(() => el.classList.remove("on"), 2200); }
async function shareText(t) {
  try { if (navigator.share) { await navigator.share({ text: t }); return; } } catch (e) { return; }
  try { await navigator.clipboard.writeText(t); toast("اتنسخ ✓"); } catch (e) { toast("مقدرناش ننسخ"); }
}

/* ================================================================= send a document as a picture (owner 2026-12-01)
   The phone draws the invoice / voucher / statement on a canvas (Arabic shaping by the phone itself) and shares it (WhatsApp …). */
async function shareDoc(what, t, key, mode) {
  try {
    await document.fonts.load("700 20px Cairo"); await document.fonts.load("400 20px Cairo");
    const doc = what === "st" ? stDoc(t, key, mode) : what === "inv" ? invDoc(t, key) : rcpDoc(key); if (!doc) return;
    const blob = await drawDoc(doc); const name = doc.file + ".png"; const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: doc.title, text: doc.text }); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); toast("اتحفظت الصورة — ابعتها من الواتساب");
  } catch (e) { if (e && e.name === "AbortError") return; console.error(e); toast("مقدرناش نعمل الصورة"); }
}
const N2 = v => nf2.format(Math.round((+v || 0) * 100) / 100);
/* season of a date for customers ('c') / suppliers ('s') — the program sends every season from V3.3.4 (owner 2026-12-03) */
function seasonOf(day, kind) {
  const l = (S.d.ssl || []).filter(x => !x[1] || (x[2] || "cs").includes(kind)); if (l.length < 2) return kind === "c" && !S.d.ssl && S.d.ssn && S.d.ssn.length ? S.d.ssn[0] : "";
  if (!day) return l[l.length - 1][0];
  for (let i = l.length - 1; i >= 0; i--) if (!l[i][1] || day >= l[i][1]) return l[i][0];
  return "";
}
const sopOn = i => !S.d.sop || S.d.sop[i] !== 0;
/* «رابط كشف الحساب» (2026-12-04): the customer's own secret link, made / stopped in the program; the phone shares it */
function linkSheet(id) {
  const p = (S.d.cust || []).find(x => x.id == id) || {};
  if (!p.lk) return sheet(`<h2 style="font-size:17px;font-weight:800">🔗 رابط كشف الحساب</h2><p class="mute" style="margin:8px 0 4px;line-height:1.9">لسه مفيش رابط للعميل ده.<br>اعمله من البرنامج على الكمبيوتر: <b>كشف حساب العميل ← 🔗 رابط الكشف</b>، وبعد أول مزامنة هيظهر هنا تبعته على طول.</p>`);
  const ph = (p.ph || "").replace(/[^\d+]/g, ""), wa = ph ? ph.replace(/^0/, "20").replace(/^\+/, "") : "";
  const txt = `السلام عليكم ${p.n}،\nده رابط كشف حسابكم لدى ${S.d.company || ""}، تقدروا تفتحوه في أي وقت وتلاقوا رصيدكم وفواتيركم محدّثة:\n${p.lk}`;
  sheet(`<h2 style="font-size:17px;font-weight:800">🔗 رابط كشف الحساب</h2><small class="mute">العميل يفتحه في أي وقت ويلاقي كشفه محدّث</small>
    <div class="lkurl">${esc(p.lk)}</div>
    <div style="display:flex;gap:8px">${wa ? `<a class="btn" style="flex:1;background:#25D366" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent(txt)}" target="_blank">${ic("wa", 18)} ابعته واتساب</a>` : ""}
      <button class="btn" style="flex:1" onclick="copyLink(${p.id})">📋 نسخ</button></div>
    <p class="mute" style="font-size:12px;margin-top:10px">الإيقاف وتغيير الإعدادات من البرنامج على الكمبيوتر.</p>`);
}
async function copyLink(id) {
  const p = (S.d.cust || []).find(x => x.id == id) || {};
  try { await navigator.clipboard.writeText(p.lk); toast("الرابط اتنسخ"); } catch (e) { shareText(p.lk); }
}
/* customer statement: net (after discount) or before discount — chosen when sending (owner 2026-12-03) */
function askStmt(id) {
  const p = (S.d.cust || []).find(x => x.id == id) || {}; const rows = stmtRows("c", id); const last = rows[rows.length - 1];
  const net = last ? last[7] : p.b, gr = last ? last[11] : p.b; const def = p.nt === 0 ? "g" : "n";
  const opt = (m, t, sub, v) => `<div class="li stopt${def === m ? " def" : ""}" onclick="closeSheet(true);shareDoc('st','c',${id},'${m}')"><div class="tx"><div>${t}${def === m ? ` <span class="tag up">المعتاد</span>` : ""}</div><small>${sub}</small></div><b>${money(v)} ج</b></div>`;
  sheet(`<h2 style="font-size:17px;font-weight:800;margin-bottom:2px">ابعت الكشف بإيه؟</h2><small class="mute">${esc(p.n || "")}</small><div style="margin-top:10px">
    ${opt("n", "الرصيد الصافي", "الفواتير بعد الخصم + عمود الخصم", net)}
    ${opt("g", "الرصيد قبل الخصم", "الفواتير بقيمتها الكاملة من غير خصومات", gr)}</div>`);
}
function stDoc(kind, id, mode) {
  const isC = kind === "c"; const p = ((isC ? S.d.cust : S.d.sup) || []).find(x => x.id == id); if (!p) return null;
  const gross = isC && mode === "g"; const rows = stmtRows(kind, id).filter(r => !gross || r[9] === "o" || r[5] + r[8] > 0.004 || r[5] + r[8] < -0.004 || r[6] > 0.004 || r[3]);
  const wd = isC && !gross && rows.some(r => r[9] !== "o" && r[8] > 0.004); const B = r => gross ? r[11] : r[7];
  const head = wd ? ["التاريخ", "البيان", "مدين", "خصم", "دائن", "الرصيد"] : ["التاريخ", "البيان", "مدين", "دائن", "الرصيد"];
  const hl = rows.map(r => r[9] !== "o" && ((r[6] > 0.004 && r[5] <= 0.004) || r[5] + (gross || wd ? r[8] : 0) < -0.004));
  const body = rows.map(r => { const dv = gross || wd ? r[5] + r[8] : r[5]; const deb = r[9] === "o" || Math.abs(dv) < 0.005 ? "" : N2(dv); const cr = r[6] ? N2(r[6]) : "";
    const desc = (r[2] && r[9] !== "o" ? (r[9] === "p" ? "سند " : r[9] === "n" ? "" : "فاتورة ") + r[2] + " — " : "") + r[1];
    return wd ? [r[0] || "", desc, deb, r[8] ? N2(r[8]) : "", cr, N2(B(r))] : [r[0] || "", desc, deb, cr, N2(B(r))]; });
  const bal = rows.length ? B(rows[rows.length - 1]) : p.b;
  return { file: `كشف_حساب_${p.n}`, title: isC ? "كشف حساب عميل" : "كشف حساب مورد", text: `كشف حساب ${p.n} — الرصيد ${nf.format(bal)} ج`, party: p.n,
           sub: ((sn => sn ? `موسم ${sn} · ` : "")(sopOn(isC ? 1 : 3) ? (isC && (S.ui.sper || "s") === "p" && S.d.ssp ? S.d.ssp[0] : seasonOf("", kind)) : "")) + `بتاريخ ${S.d.today || ""}`, head, body, hl, w: wd ? [.15, .37, .13, .1, .12, .13] : [.16, .42, .14, .14, .14],
           totals: (isC && p.lp ? [["آخر دفعة", `${N2(p.la)} ج — ${p.lp}`]] : []).concat([[gross ? "الرصيد المستحق (قبل الخصم)" : "الرصيد المستحق", N2(bal) + " ج"]]) };
}
function invDoc(t, key) {
  const v = ((t === "s" ? S.d.sid : S.d.pid) || {})[key]; if (!v) return null; const [pid, no, d, lines, prev, cur, pays] = v; const isS = t === "s";
  const p = ((isS ? S.d.cust : S.d.sup) || []).find(x => x.id == pid) || {}; const ret = /^P?R/.test(no); const sg = ret ? -1 : 1;
  const gross = lines.reduce((a, l) => a + l[6] + l[5], 0) * sg, disc = lines.reduce((a, l) => a + l[5], 0) * sg;
  const tot = disc ? [["الإجمالي قبل الخصم", N2(gross)], ["الخصم", `(${N2(disc)})`], ["الصافي", N2(gross - disc)]] : [["الإجمالي", N2(gross - disc)]];
  pays.forEach(x => tot.push([`المدفوع (${x[0]})`, `(${N2(x[1])})`])); tot.push(["الرصيد السابق", N2(prev)], ["الرصيد الحالي", N2(cur) + " ج"]);
  return { file: `${ret ? "مرتجع" : "فاتورة"}_${no}_${p.n || ""}`, title: `${ret ? "مرتجع" : isS ? "فاتورة مبيعات" : "فاتورة مشتريات"} رقم ${no}`, text: `${ret ? "مرتجع" : "فاتورة"} ${no} — ${p.n || ""}`,
           party: p.n || "", sub: `التاريخ ${d}` + ((sn => sn ? ` · موسم ${sn}` : "")(sopOn(isS ? 0 : 2) ? seasonOf(d, isS ? "c" : "s") : "")), head: isS ? ["الصنف", "الكمية", "السعر", "الخصم", "الإجمالي"] : ["الصنف", "الكمية", "السعر", "الإجمالي"],
           body: lines.map(l => isS ? [l[0], l[2] ? N2(Math.abs(l[2])) : "—", l[2] ? N2(l[3]) : "—", l[5] ? N2(Math.abs(l[5])) : "—", N2(Math.abs(l[6]))] : [l[0], l[2] ? N2(Math.abs(l[2])) : "—", l[2] ? N2(l[3]) : "—", N2(Math.abs(l[6]))]),
           w: isS ? [.42, .13, .14, .13, .18] : [.5, .15, .15, .2], totals: tot };
}
function rcpDoc(i) {
  const r = (S.d.rcp || [])[i]; if (!r) return null; const isC = r[0] === "c"; const p = ((isC ? S.d.cust : S.d.sup) || []).find(x => x.id == r[1]) || {};
  const body = [["المبلغ", N2(r[5]) + " ج"], ["طريقة الدفع", r[4]], ["البنك / الحساب", r[6]], ["المرجع / رقم الشيك", r[7]], ["الاستحقاق", r[8]], ["الرصيد قبل", N2(r[11])], ["الرصيد بعد", N2(r[12])]].filter(x => x[1]);
  return { file: `${isC ? "سند_قبض" : "سند_صرف"}_${r[2]}`, title: `${isC ? "سند قبض" : "سند صرف"} رقم ${r[2]}`, text: `${isC ? "سند قبض" : "سند صرف"} ${r[2]} — ${N2(r[5])} ج`, party: p.n || "",
           sub: `التاريخ ${r[3]}`, head: ["البيان", "القيمة"], body, w: [.45, .55], totals: [] };
}
async function drawDoc(doc) {
  const W = 1000, P = 44, rowH = 46, G = "#042C25", GOLD = "#C9A227"; const rows = doc.body.slice(0, 400);
  const H = 260 + rowH * (rows.length + 1) + 62 * doc.totals.length + 110;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"); c.direction = "rtl";
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.fillStyle = G; c.fillRect(0, 0, W, 150); c.fillStyle = GOLD; c.fillRect(0, 150, W, 6);
  const txt = (t, x, y, sz, col, wt = 400, al = "right", mw) => { c.font = `${wt} ${sz}px Cairo, sans-serif`; c.fillStyle = col; c.textAlign = al; c.fillText(String(t ?? ""), x, y, mw); };
  txt(S.d.company || "", W - P, 66, 34, "#fff", 700); txt(doc.title, W - P, 116, 26, "#E8D9A8", 700); txt("TEKZAH", P, 66, 22, GOLD, 700, "left");
  txt(doc.party, W - P, 208, 28, G, 700); txt(doc.sub, P, 208, 20, "#5F6F6A", 400, "left");
  let y = 236; const cols = doc.w.map(f => f * (W - 2 * P)); const xs = []; let x = W - P; for (const w of cols) { xs.push([x, w]); x -= w; }
  c.fillStyle = "#EEF4F1"; c.fillRect(P, y, W - 2 * P, rowH); doc.head.forEach((h, j) => txt(h, xs[j][0] - 10, y + 31, 19, G, 700, "right", xs[j][1] - 16)); y += rowH;
  rows.forEach((r, i) => { const red = doc.hl && doc.hl[i]; if (red || i % 2) { c.fillStyle = red ? "#FDECEC" : "#F8FAF9"; c.fillRect(P, y, W - 2 * P, rowH); }
    if (red) { c.fillStyle = "#E5484D"; c.fillRect(W - P - 5, y, 5, rowH); }
    r.forEach((v, j) => txt(v, xs[j][0] - 10, y + 30, 18, red && j > 1 && j < r.length - 1 && v ? "#B42318" : "#13241F", j === r.length - 1 ? 700 : 400, "right", xs[j][1] - 16)); y += rowH; });
  c.strokeStyle = G; c.lineWidth = 2; c.beginPath(); c.moveTo(P, y + 4); c.lineTo(W - P, y + 4); c.stroke(); y += 18;
  doc.totals.forEach(([k, v], i) => { const last = i === doc.totals.length - 1 && doc.totals.length > 1 || doc.totals.length === 1;
    if (last) { c.fillStyle = G; c.fillRect(P, y, W - 2 * P, 52); txt(k, W - P - 16, y + 35, 22, "#fff", 700); txt(v, P + 16, y + 35, 24, GOLD, 700, "left"); }
    else { txt(k, W - P - 16, y + 35, 20, "#3E5049"); txt(v, P + 16, y + 35, 20, "#13241F", 700, "left"); } y += 62; });
  txt(`TEKZAH · ${S.d.today || ""}`, W / 2, H - 30, 16, "#9AA7A2", 400, "center");
  return await new Promise(res => cv.toBlob(res, "image/png"));
}

/* ================================================================= settings actions */
function applyTheme() { document.documentElement.setAttribute("data-theme", "light"); }      // always light (owner 2026-11-30)
function setTheme(t) { ls.set(LS.theme, t); applyTheme(); render(); }
function unlink() {
  const others = profs().filter(x => x.b !== ((S.cfg && S.cfg.b) || (dev() || {}).b));
  if (!confirm(others.length ? "فصل الشركة دي بس من الموبايل؟ الشركات التانية هتفضل." : "متأكد؟ البيانات والربط هيتمسحوا من الموبايل ده.")) return;
  if (ls.get(LS.push)) pushOff(true); clearTimeout(_pollT); const b = (S.cfg && S.cfg.b) || (dev() || {}).b;
  clearActive(); if (b) { ls.del("tz.p." + b); ls.set(LS.profs, JSON.stringify(others)); }
  if (others.length) { switchTo(others[0].b); return; }
  ls.del(LS.pin); render();
}
function pasteLink() {
  const r = cfgFromText($("#paste").value);
  if (r === "old") { toast("حدّث البرنامج على الكمبيوتر الأول"); return; }
  if (!r) { toast("اللينك مش كامل — انسخه تاني من «تطبيق الموبايل» على البرنامج"); return; }
  S.pairMsg = "";
}

/* ---- notifications (Web Push). The main PC sends them; the phone only registers here. */
async function rpc(fn, body) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.text()).slice(0, 200)); return r;
}
async function pushOn(mode, quiet) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (ios && !standalone) { toast("ثبّت التطبيق على الشاشة الرئيسية الأول وافتحه من هناك"); return; }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { toast("الموبايل ده مش بيدعم الإشعارات"); return; }
  if (!S.d || !S.d.vapid) { toast("حدّث البرنامج على الكمبيوتر الأول"); return; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { toast("لازم توافق على الإشعارات من إعدادات الموبايل"); return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(S.d.vapid) });
    const j = sub.toJSON();
    const types = ls.get(LS.ptypes, "inv,col,chq,pur,low");
    await rpc("tz_sub_set", { p_box: S.cfg.b, p_endpoint: j.endpoint, p_sub: JSON.stringify(j), p_mode: mode + "|" + types });
    ls.set(LS.push, mode); if (quiet) { render(); return; } toast(mode === "each" ? "هيوصلك إشعار مع كل تحديث ✓" : mode === "hour" ? "هيوصلك ملخص كل ساعة ✓" : "هيوصلك ملخص اليوم بالليل ✓"); render();
  } catch (e) { console.error(e); toast("مقدرناش نفعّل الإشعارات — اتأكد من النت وجرّب تاني"); }
}
async function pushOff(quiet) {
  try {
    const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const ep = sub.endpoint; const others = profs().some(x => x.b !== S.cfg.b && (JSON.parse(ls.get("tz.p." + x.b, "{}")).push));
      await rpc("tz_sub_del2", { p_endpoint: ep, p_box: S.cfg.b }).catch(() => rpc("tz_sub_del", { p_endpoint: ep }).catch(() => {}));
      if (!others) await sub.unsubscribe();
    }
  } catch (e) {}
  ls.del(LS.push); if (!quiet) { toast("اتقفلت الإشعارات"); render(); }
}
const PTYPES = [["inv", "فواتير المبيعات"], ["col", "التحصيلات"], ["chq", "الشيكات"], ["pur", "المشتريات والمدفوعات"], ["low", "أصناف قرّبت تخلص"]];
function togType(t) {
  const cur = new Set(ls.get(LS.ptypes, "inv,col,chq,pur,low").split(",").filter(Boolean));
  cur.has(t) ? cur.delete(t) : cur.add(t);
  if (!cur.size) { toast("سيب نوع واحد على الأقل — أو اقفل الإشعارات"); return; }
  ls.set(LS.ptypes, [...cur].join(",")); render(); const m = ls.get(LS.push); if (m) pushOn(m, true);
}
/* number on the app icon = alerts waiting (iPhone 16.4+ when the app is on the home screen) */
function appBadge() { try { const n = S.d ? K().alerts : 0; if (navigator.setAppBadge) n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } catch (e) {} }

/* ---- PIN lock (hash stored, never the PIN itself) */
async function h(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tz|" + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
let _pin = "", _pinMode = null, _pinFirst = "";
function lockScreen() {
  const title = _pinMode === "set1" ? "اختار رقم سري من 4 أرقام" : _pinMode === "set2" ? "اكتب الرقم تاني للتأكيد" : "اكتب الرقم السري";
  return `<div class="lock"><img src="tz-icon-192.png" style="width:64px;height:64px;border-radius:18px"><div style="font-weight:800;font-size:17px">${title}</div>
    <div class="pins" id="pins">${[0, 1, 2, 3].map(i => `<i class="${i < _pin.length ? "on" : ""}"></i>`).join("")}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button onclick="pinKey('${n}')">${n}</button>`).join("")}<button onclick="${_pinMode ? "pinCancel()" : ""}" style="font-size:14px">${_pinMode ? "إلغاء" : ""}</button><button onclick="pinKey('0')">0</button><button onclick="pinKey('del')" style="font-size:18px">⌫</button></div></div>`;
}
async function pinKey(k) {
  if (k === "del") _pin = _pin.slice(0, -1); else if (_pin.length < 4) _pin += k;
  $("#app").innerHTML = lockScreen(); if (_pin.length < 4) return;
  if (_pinMode === "set1") { _pinFirst = _pin; _pin = ""; _pinMode = "set2"; $("#app").innerHTML = lockScreen(); return; }
  if (_pinMode === "set2") {
    if (_pin === _pinFirst) { ls.set(LS.pin, await h(_pin)); _pinMode = null; _pin = ""; S.locked = false; toast("اتفعّل القفل ✓"); render(); }
    else { _pin = ""; _pinMode = "set1"; $("#app").innerHTML = lockScreen(); shake(); toast("الرقمين مش زي بعض"); }
    return;
  }
  if (await h(_pin) === ls.get(LS.pin)) { _pin = ""; S.locked = false; render(); if (S.cfg) pull(); } else { _pin = ""; setTimeout(() => { $("#app").innerHTML = lockScreen(); shake(); }, 120); }
}
function shake() { const p = $("#pins"); if (p) { p.classList.add("shake"); if (navigator.vibrate) navigator.vibrate(120); } }
function pinSetup() { _pinMode = "set1"; _pin = ""; S.locked = true; render(); }
function pinCancel() { _pinMode = null; _pin = ""; S.locked = false; render(); }
function pinOff() { if (confirm("تشيل القفل بالرقم السري؟")) { ls.del(LS.pin); render(); } }

/* ================================================================= start */
async function boot() {
  applyTheme();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(r => { try { r.update(); } catch (x) {} }).catch(() => {});
  S.cfg = readCfg();
  if (S.cfg) await loadCache();
  if (!S.cfg && dev()) devPoll();
  S.online = navigator.onLine;
  if (ls.get(LS.pin) && !(S.cfg && S.cfg.fresh)) S.locked = true;
  history.replaceState({ d: 0 }, "");
  render(); hideSplash();
  if (S.cfg && !S.locked) pull();
}
/* 1.3.2: opening screen (owner design) — stays at least ~1 second, then fades out */
const T0 = Date.now();
function hideSplash() {
  const sp = document.getElementById("splash"); if (!sp) return;
  setTimeout(() => { sp.classList.add("out"); setTimeout(() => sp.remove(), 450); }, Math.max(0, 1000 - (Date.now() - T0)));
}
window.addEventListener("online", () => { S.online = true; pull(); });
window.addEventListener("offline", () => { S.online = false; render(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") { S.hiddenAt = Date.now(); return; }
  if (ls.get(LS.pin) && S.hiddenAt && Date.now() - S.hiddenAt > 60000) { S.locked = true; _pin = ""; render(); return; }
  if (S.cfg && !S.locked) pull();
});
setInterval(() => { if (document.visibilityState === "visible" && S.cfg && !S.locked) pull(); }, 120000);
boot();
/* ================= light motion (2026-12-02) ================= */
let _lastView = "";
function motion(viewKey) {
  const app = $("#app"); if (!app) return;
  const fresh = viewKey !== _lastView; _lastView = viewKey;
  if (!fresh || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter");
  setTimeout(() => app.classList.remove("enter"), 900);
  countUp(app.querySelectorAll(".kpi b, .hero b, .bigamt, .kv.tb b"));
}
/* the big numbers count up from 0 the first time a screen opens */
function countUp(els) {
  els.forEach(el => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const m = n.nodeValue.match(/[\d,]+(\.\d+)?/); if (!m) continue;
      const target = parseFloat(m[0].replace(/,/g, "")); if (!(target > 0)) break;
      const dec = (m[1] || "").length - 1 > 0 ? m[1].length - 1 : 0; const pre = n.nodeValue.slice(0, m.index), post = n.nodeValue.slice(m.index + m[0].length);
      const fmt = v => v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
      const node = n, t0 = performance.now(), dur = 700;
      const step = t => { const p = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - p, 3); node.nodeValue = pre + fmt(target * e) + post; if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step); break;
    }
  });
}

/* ================= pull down to refresh (owner 2026-12-02) ================= */
(function () {
  let y0 = null, dy = 0, el = null; const MAX = 90, GO = 64;
  const ind = () => el || (el = Object.assign(document.createElement("div"), { className: "ptr", innerHTML: ic("refresh", 20) }), document.body.append(el), el);
  addEventListener("touchstart", e => { y0 = (($("#app") || {}).scrollTop <= 0 && S.d && !S.locked && !document.querySelector(".sheet.on") && e.touches.length === 1) ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  addEventListener("touchmove", e => {
    if (y0 === null) return; dy = Math.max(0, Math.min(MAX, (e.touches[0].clientY - y0) * .5)); if (($("#app") || {}).scrollTop > 0) { y0 = null; dy = 0; }
    const i = ind(); i.style.transform = `translate(-50%, ${dy - 44}px) rotate(${dy * 4}deg)`; i.style.opacity = Math.min(1, dy / GO); i.classList.toggle("ready", dy >= GO);
  }, { passive: true });
  addEventListener("touchend", () => {
    if (y0 === null || !el) { y0 = null; return; } const go = dy >= GO; y0 = null;
    if (go) { el.classList.add("spin2"); el.style.transform = "translate(-50%, 18px)"; Promise.resolve(pull(true)).finally(() => setTimeout(() => { el.classList.remove("spin2"); el.style.transform = "translate(-50%, -44px)"; el.style.opacity = 0; }, 400)); }
    else { el.style.transform = "translate(-50%, -44px)"; el.style.opacity = 0; }
  });
})();
document.addEventListener("visibilitychange", () => { if (!document.hidden) { appBadge(); fixShift(); } });
/* 1.2.4: the page itself never scrolls (only #app does). If the iPhone keyboard or a bounce moved the whole page, put it back,
   so the tab bar always sits on the bottom edge of the screen. */
function fixShift() { if (scrollX || scrollY) window.scrollTo(0, 0); fitScreen(); }
/* 1.2.8: iPhone home-screen app (iOS 26) sometimes reports a screen that is shorter than the real one by the status-bar height —
   the tab bar then floats above the bottom with an empty strip under it. Size the app to the real screen and pin the bottom bars to it. */
function fitScreen() {
  const r = document.documentElement.style, ih = innerHeight;
  let h = Math.max(ih, document.documentElement.clientHeight || 0, (visualViewport && visualViewport.height) || 0);
  const standalone = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    const sh = innerWidth > ih ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    if (sh > h && sh - h <= 140) h = sh;
  }
  r.setProperty("--apph", h + "px"); r.setProperty("--gap", (ih - h) + "px");
}
fitScreen(); addEventListener("resize", fitScreen); addEventListener("orientationchange", () => setTimeout(fitScreen, 300));
document.addEventListener("focusout", () => setTimeout(fixShift, 50));
window.visualViewport && visualViewport.addEventListener("resize", () => setTimeout(fixShift, 50));
addEventListener("scroll", fixShift, { passive: true });

/* 1.4.1: iPhone's own date box came out wider than the card and wrote «Dec 2026 4». We show the date ourselves, in Arabic, and keep the
   real (invisible) date input on top of it, so tapping still opens the iPhone date wheel. */
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
function arDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ""); if (!m) return "اختار التاريخ";
  const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const wd = days[new Date(+m[1], +m[2] - 1, +m[3]).getDay()];
  return `${wd} ${+m[3]} ${AR_MONTHS[+m[2] - 1]} ${m[1]}`;                    // owner 2026-12-04: the full date (day name too)
}
function dateBox(v, key) {
  return `<label class="inp dbox"><span>${esc(arDate(v))}</span><i>📅</i>
    <input type="date" value="${esc(v || "")}" onchange="pfSet('${key}', this.value);this.parentNode.firstChild.textContent=arDate(this.value)" oninput="pfSet('${key}', this.value);this.parentNode.firstChild.textContent=arDate(this.value)"></label>`;
}

/* 1.4.1 (owner): payment methods as a clear list to pick from — icon + kind + name, the chosen one green with ✓ */
function pmRow(x, i, on) {
  const t = String(x[0] || ""); const k = t.includes(":") ? t.split(":")[0].trim() : ""; const name = t.includes(":") ? t.slice(t.indexOf(":") + 1).trim() : t;
  const ic = x[1] === "شيك بنكي" ? "🧾" : k === "بنك" ? "🏦" : k === "محفظة" ? "📱" : k === "خزنة" || x[1] === "نقدي" ? "💵" : "💳";
  const sub = x[1] === "شيك بنكي" ? "يتسجل في حافظة الشيكات" : k || x[1] || "";
  return `<button class="pmrow ${on ? "on" : ""}" onclick="pfSet('mi', ${i});render()"><span class="pmic">${ic}</span>
    <span class="pmtx"><b>${esc(name)}</b>${sub && sub !== name ? `<small>${esc(sub)}</small>` : ""}</span><span class="pmck">${on ? "✓" : ""}</span></button>`;
}
