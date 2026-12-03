const $ = id => document.getElementById(id);

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => String(s ?? "").slice(0, n);

const safeUrl = u => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch { return ""; } };

const sanitize = s => {
  if (!s || typeof s !== "object") return null;
  const url = safeUrl(s.url_resolved), id = clip(s.stationuuid, 64);
  if (!url || !id) return null;
  return { stationuuid: id, name: clip(s.name, 120).trim() || "Radio", url_resolved: url, favicon: safeUrl(s.favicon),
    country: clip(s.country, 60), tags: clip(s.tags, 160), bitrate: Number(s.bitrate) || 0, ok: s.lastcheckok !== 0 };
};

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {  } }
};

const lowEnd = () => (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || matchMedia("(prefers-reduced-motion:reduce)").matches;
let LITE = (() => { const v = store.get("lite", null); return v === null ? !!lowEnd() : !!v; })();
const applyLite = () => document.documentElement.classList.toggle("lite", LITE);
const setLite = b => { LITE = b; store.set("lite", b); applyLite(); };
applyLite();

const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const ic = (n, c = "") => `<svg class="ic ${c}"><use href="#i-${n}"/></svg>`;

const toast = m => {
  const t = $("toast"); t.textContent = m; t.classList.add("show");
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 3000);
};

async function fetchJSON(url, ms = 10000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, referrerPolicy: "no-referrer", credentials: "omit" });
    if (!r.ok) throw new Error(r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

let MIRRORS = ["https://de1.api.radio-browser.info/json"], mirror = 0;
(async () => {
  try {
    const l = await fetchJSON("https://all.api.radio-browser.info/json/servers", 5000);
    const names = [...new Set((Array.isArray(l) ? l : []).map(x => String(x && x.name || "")).filter(n => /^[a-z0-9-]+\.api\.radio-browser\.info$/.test(n)))];
    if (names.length) { MIRRORS = names.map(n => `https://${n}/json`); mirror = Math.floor(Math.random() * MIRRORS.length); }
  } catch { /* on garde de1 */ }
})();
async function api(path, ms = 8000) {
  let last;
  for (let k = 0, n = Math.min(3, MIRRORS.length); k < n; k++) {
    const i = (mirror + k) % MIRRORS.length;
    try { const d = await fetchJSON(MIRRORS[i] + path, ms); mirror = i; return d; } catch (e) { last = e; }
  }
  throw last;
}
const mixed = s => location.protocol === "https:" && s.url_resolved.startsWith("http:");
const clean = l => {
  const seen = new Set();
  return (Array.isArray(l) ? l : []).map(sanitize).filter(s => s && s.ok && !mixed(s) && !/\.(html?|php|asp)(\?|$)/i.test(s.url_resolved) && !seen.has(s.url_resolved) && seen.add(s.url_resolved));
};
const query = (q, n, off = 0) => `/stations/search?${q}${q ? "&" : ""}hidebroken=true&order=clickcount&reverse=true&limit=${n}${off ? "&offset=" + off : ""}`;
const loadPage = async (q, n, off = 0) => {
  const raw = await api(query(q, n, off));
  return { list: clean(raw), end: !Array.isArray(raw) || raw.length < n };
};
const load = async (q, n = LITE ? 12 : 24) => { try { return (await loadPage(q, n)).list; } catch { return []; } };

document.addEventListener("load", e => { const i = e.target; if (i.tagName === "IMG" && i.parentNode) { i.classList.add("ok"); i.parentNode.classList.remove("wait"); } }, true);
document.addEventListener("error", e => { const i = e.target; if (i.tagName === "IMG" && i.parentNode) { const p = i.parentNode; i.remove(); p.classList.remove("wait"); } }, true);
