const GENRES = [["Pop", "pop"], ["Rock", "rock"], ["Jazz", "jazz"], ["Électro", "electronic"], ["Hip-hop", "hiphop"], ["Classique", "classical"],
  ["Reggae", "reggae"], ["Infos", "news"], ["Talk", "talk"], ["Chill", "chillout"], ["Latino", "latin"], ["Country", "country"]];
const SHELVES = [["Les plus écoutées dans le monde", ""], ["Radios françaises", "country=France&countryExact=true"], ["Jazz et lounge", "tag=jazz"],
  ["Rock", "tag=rock"], ["Électro", "tag=electronic"], ["Infos et actualités", "tag=news"], ["Classique", "tag=classical"], ["Hip-hop", "tag=hiphop"]];

function setNav(on) {
  $("nH").classList.toggle("on", on === "h"); $("nB").classList.toggle("on", on === "b"); $("main").scrollTop = 0;
}
function fillShelf(title, q, my) {
  const box = skeleton(); section(title, box);
  load(q).then(l => {
    if (my !== S.tok) return;
    if (!l.length) { box.previousSibling.remove(); box.remove(); return; }
    box.replaceWith(grid(l, "shelf")); marks(); hearts();
  });
}
function home() {
  const my = ++S.tok; setNav("h"); $("q").value = "";
  const h = new Date().getHours(), g = h < 5 || h >= 18 ? "Bonsoir" : h < 12 ? "Bonjour" : "Bon après-midi";
  view.innerHTML = `<h1>${g}</h1>`;
  const mix = [...S.favs.slice().reverse(), ...S.recent].filter((s, i, x) => x.findIndex(y => y.stationuuid === s.stationuuid) === i).slice(0, 8);
  if (mix.length) { const t = document.createElement("div"); t.className = "tiles"; mix.forEach((s, i) => t.appendChild(tile(s, mix, i))); view.appendChild(t); }
  if (S.recent.length) section("Écoutées récemment", grid(S.recent, "shelf"));
  SHELVES.forEach(([t, q]) => fillShelf(t, q, my));
  marks(); hearts();
}
async function browse() {
  const my = ++S.tok; setNav("b"); view.innerHTML = "<h1>Parcourir</h1>";
  const c = document.createElement("div"); c.className = "cats";
  GENRES.forEach(([n, t], i) => {
    const d = document.createElement("div"); d.className = "cat"; d.style.setProperty("--c", `hsl(${hue(n)} 70% 58%)`);
    d.innerHTML = `<b>${esc(n)}</b><small>Genre</small>`; d.onclick = () => showList(n, `tag=${t}`); c.appendChild(stagger(d, i));
  });
  section("Genres", c);
  const box = skeleton(8, "cats"); section("Pays", box);
  try {
    const d = (await fetchJSON(API_BASE + "/countries?hidebroken=true")).filter(x => x.stationcount > 0).sort((x, y) => y.stationcount - x.stationcount).slice(0, 60);
    if (my !== S.tok) return;
    const g = document.createElement("div"); g.className = "cats";
    d.forEach((x, i) => {
      const e = document.createElement("div"); e.className = "cat"; e.style.setProperty("--c", "#3a3a3a");
      e.innerHTML = `<span class="cc">${esc(clip(x.iso_3166_1 || "--", 3))}</span><b>${esc(clip(x.name, 60))}</b><small>${Number(x.stationcount) || 0} stations</small>`;
      e.onclick = () => showList(clip(x.name, 60), `country=${encodeURIComponent(clip(x.name, 60))}&countryExact=true`); g.appendChild(stagger(e, i));
    });
    box.replaceWith(g);
  } catch { box.replaceWith(Object.assign(document.createElement("p"), { className: "msg", textContent: "Impossible de charger les pays." })); }
}
async function showList(title, q) {
  const my = ++S.tok; setNav("b");
  view.innerHTML = `<h1>${esc(title)}</h1>`; const sk = skeleton(12, "grid"); view.appendChild(sk);
  const l = await load(q, 80); if (my !== S.tok) return;
  sk.remove(); l.length ? view.appendChild(grid(l)) : view.insertAdjacentHTML("beforeend", '<p class="msg">Aucune station trouvée.</p>');
  marks(); hearts();
}
let timer;
$("q").oninput = e => {
  clearTimeout(timer); const v = e.target.value.trim();
  if (!v) return home(); if (v.length < 2) return;
  timer = setTimeout(async () => {
    const my = ++S.tok; setNav("b"); $("nB").classList.remove("on");
    view.innerHTML = `<h1>Résultats pour « ${esc(v)} »</h1>`; const sk = skeleton(12, "grid"); view.appendChild(sk);
    const [n, t] = await Promise.all([load("name=" + encodeURIComponent(v), 60), load("tag=" + encodeURIComponent(v), 40)]);
    if (my !== S.tok) return;
    const all = [...n, ...t].filter((s, i, x) => x.findIndex(y => y.stationuuid === s.stationuuid) === i);
    sk.remove(); all.length ? view.appendChild(grid(all)) : view.insertAdjacentHTML("beforeend", '<p class="msg">Rien trouvé. Essaie un autre nom, un genre ou un pays.</p>');
    marks(); hearts();
  }, 350);
};
$("nH").onclick = $("hb").onclick = home; $("nB").onclick = browse;

renderLib(); home();
