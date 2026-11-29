"use strict";
/* ===== État partagé et composants d'interface ===== */
const S = {
  favs: store.get("favorites", []).map(sanitize).filter(Boolean),
  recent: store.get("recent", []).map(sanitize).filter(Boolean),
  Q: [], qi: 0, cur: null, tok: 0
};
const view = $("view");
const isFav = id => S.favs.some(f => f.stationuuid === id);
const freq = st => (st.tags.match(/\d+[.,]?\d*\s*(FM|MHz|AM|kHz)/i) || [""])[0];
const sub = st => [st.country, st.tags.split(",")[0], st.bitrate ? st.bitrate + " kbps" : ""].filter(Boolean).join(" · ");
const initials = n => n.trim().slice(0, 2).toUpperCase();

const cover = st => `<div class="cv${st.favicon ? " wait" : ""}"><div class="fb g${hue(st.name) % 12}">${esc(initials(st.name))}</div>${st.favicon ? `<img src="${esc(st.favicon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ""}</div>`;
const stagger = (el, i) => { el.style.setProperty("--i", i); return el; };

function card(st, list, i) {
  const d = document.createElement("div"); d.className = "card"; d.dataset.id = st.stationuuid;
  d.innerHTML = `<div class="cw">${cover(st)}<span class="eq"><i></i><i></i><i></i></span><button class="hr" data-h="${esc(st.stationuuid)}" title="Favori" aria-label="Favori">${ic("heart")}</button><button class="go" aria-label="Écouter">${ic("play", "f")}</button></div><b>${esc(st.name)}</b><small>${esc(sub(st) || "Radio")}</small>`;
  d.onclick = () => play(list, i);
  d.querySelector(".hr").onclick = e => { e.stopPropagation(); toggleFav(st); };
  return stagger(d, i);
}
const grid = (l, c = "grid") => { const d = document.createElement("div"); d.className = c; l.forEach((s, i) => d.appendChild(card(s, l, i))); return d; };
function tile(st, list, i) {
  const d = document.createElement("div"); d.className = "tile"; d.dataset.id = st.stationuuid;
  d.innerHTML = `${cover(st)}<b>${esc(st.name)}</b>`; d.onclick = () => play(list, i); return stagger(d, i);
}
function skeleton(n = 8, cls = "shelf") {
  const d = document.createElement("div"); d.className = cls;
  d.innerHTML = '<div class="card sk"><div class="cv wait"></div><i class="bar"></i><i class="bar s"></i></div>'.repeat(n); return d;
}
function section(title, node) { const h = document.createElement("h2"); h.textContent = title; view.append(h, node); }

function renderLib() {
  const L = $("lib"); L.innerHTML = `<div class="lh"><span>Bibliothèque</span><b>${S.favs.length}</b></div>`;
  if (!S.favs.length) { L.insertAdjacentHTML("beforeend", '<div class="empty">Appuie sur le coeur d’une station pour la retrouver ici.</div>'); return; }
  S.favs.forEach((st, i) => {
    const r = document.createElement("div"); r.className = "row"; r.dataset.id = st.stationuuid;
    r.innerHTML = `${cover(st)}<div><b>${esc(st.name)}</b><small>${esc(st.country || "Radio")}</small></div>`;
    r.onclick = () => play(S.favs, i); L.appendChild(stagger(r, i));
  });
  marks();
}
function marks() { document.querySelectorAll("[data-id]").forEach(e => e.classList.toggle("on", !!S.cur && e.dataset.id === S.cur.stationuuid)); }
function hearts() { document.querySelectorAll("[data-h]").forEach(b => b.classList.toggle("on", isFav(b.dataset.h))); const f = !!S.cur && isFav(S.cur.stationuuid); $("nl").classList.toggle("on", f); $("fl").classList.toggle("on", f); }
function toggleFav(st) {
  S.favs = isFav(st.stationuuid) ? S.favs.filter(f => f.stationuuid !== st.stationuuid) : [...S.favs, st];
  store.set("favorites", S.favs); hearts(); renderLib();
  toast(isFav(st.stationuuid) ? "Ajoutée à ta bibliothèque" : "Retirée de ta bibliothèque");
}
