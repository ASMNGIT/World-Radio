"use strict";
/* ===== Utilitaires, sécurité et accès API ===== */
const $ = id => document.getElementById(id);
const API_BASE = "https://de1.api.radio-browser.info/json";

/* Échappe tout texte inséré dans du HTML (protection XSS) */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clip = (s, n) => String(s ?? "").slice(0, n);

/* N'autorise que des URL http(s) */
const safeUrl = u => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch { return ""; } };

/* Ne garde que les champs attendus et les valide (API ou localStorage) */
const sanitize = s => {
  if (!s || typeof s !== "object") return null;
  const url = safeUrl(s.url_resolved), id = clip(s.stationuuid, 64);
  if (!url || !id) return null;
  return { stationuuid: id, name: clip(s.name, 120).trim() || "Radio", url_resolved: url, favicon: safeUrl(s.favicon),
    country: clip(s.country, 60), tags: clip(s.tags, 160), bitrate: Number(s.bitrate) || 0, ok: s.lastcheckok !== 0 };
};

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } }
};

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

/* Nettoie, filtre les flux cassés et déduplique */
const clean = l => {
  const seen = new Set();
  return (Array.isArray(l) ? l : []).map(sanitize).filter(s => s && s.ok && !/\.(html?|php|asp)(\?|$)/i.test(s.url_resolved) && !seen.has(s.url_resolved) && seen.add(s.url_resolved));
};
const load = async (q, n = 24) => {
  try { return clean(await fetchJSON(`${API_BASE}/stations/search?${q}${q ? "&" : ""}hidebroken=true&order=clickcount&reverse=true&limit=${n}`)); }
  catch { return []; }
};

/* Chargement des images : loader tant que l'image arrive, repli propre si elle échoue */
document.addEventListener("load", e => { const i = e.target; if (i.tagName === "IMG" && i.parentNode) { i.classList.add("ok"); i.parentNode.classList.remove("wait"); } }, true);
document.addEventListener("error", e => { const i = e.target; if (i.tagName === "IMG" && i.parentNode) { const p = i.parentNode; i.remove(); p.classList.remove("wait"); } }, true);
