const GENRES = [["Pop", "pop"], ["Rock", "rock"], ["Jazz", "jazz"], ["Électro", "electronic"], ["Hip-hop", "hiphop"], ["Classique", "classical"],
  ["Reggae", "reggae"], ["Infos", "news"], ["Talk", "talk"], ["Chill", "chillout"], ["Latino", "latin"], ["Country", "country"]];
const SHELVES = [["Les plus écoutées dans le monde", ""], ["Jazz et lounge", "tag=jazz"],
  ["Rock", "tag=rock"], ["Électro", "tag=electronic"], ["Infos et actualités", "tag=news"], ["Classique", "tag=classical"], ["Hip-hop", "tag=hiphop"]];

const REGION = (() => {
  try { const l = new Intl.Locale(navigator.language), r = l.region || l.maximize().region || ""; return /^[A-Z]{2}$/.test(r) ? r : ""; } catch { return ""; }
})();
const regionName = () => { try { return new Intl.DisplayNames(["fr"], { type: "region" }).of(REGION) || REGION; } catch { return REGION; } };

const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
const nav = h => (location.hash === h ? route() : (location.hash = h));

function route() {
  const [r = "", ...rest] = location.hash.replace(/^#\/?/, "").split("/"), a = clip(dec(rest.join("/")), 64);
  if (r !== "recherche") $("q").value = "";
  switch (r) {
    case "parcourir": return browse();
    case "favoris": return library();
    case "recherche": $("q").value = a; return a.length > 1 ? search(a) : searchPage();
    case "genre": return showList(GENRES.find(g => g[1] === a)?.[0] || a, "tag=" + encodeURIComponent(a));
    case "pays": return showList(a, `country=${encodeURIComponent(a)}&countryExact=true`);
    case "station": return shared(a);
    default: return home();
  }
}

function setNav(on, keep) {
  ["H", "B", "S", "L"].forEach(k => $("n" + k).classList.toggle("on", on === k.toLowerCase()));
  if (!keep) $("main").scrollTop = 0;
}

function pager(fetchPage, my, empty = "Aucune station trouvée.") {
  const PS = 48, MAXP = 4, main = $("main");
  const items = [], seen = new Set(), ranges = [], nodes = [];
  let lo = 0, hi = -1, busy = false, end = false, failed = false, spacer = 0, ticking = false;
  const el = document.createElement("div"), top = document.createElement("div"), g = document.createElement("div"), bot = document.createElement("div");
  el.className = "pg"; g.className = "grid"; bot.className = "more"; el.append(top, g, bot);

  const near = n => { const r = n.getBoundingClientRect(), m = main.getBoundingClientRect(); return r.bottom > m.top - 700 && r.top < m.bottom + 700; };
  const gh = () => g.getBoundingClientRect().height;
  const setSpacer = v => { spacer = Math.max(0, v); top.style.height = spacer + "px"; };

  function show(p, atEnd) {
    const [s, e] = ranges[p];
    const els = items.slice(s, e).map((st, j) => { const c = card(st, items, s + j); c.style.setProperty("--i", j); return c; });
    nodes[p] = els; atEnd ? g.append(...els) : g.prepend(...els);
  }
  function drop(fromTop) {
    const p = fromTop ? lo : hi, h0 = gh();
    nodes[p].forEach(n => n.remove()); nodes[p] = null;
    if (fromTop) { setSpacer(spacer + h0 - gh()); lo++; } else hi--;
  }
  async function next() {
    const p = hi + 1;
    if (busy || failed || (!ranges[p] && end)) return;
    busy = true; bot.classList.add("ld");
    try {
      if (!ranges[p]) {
        const r = await fetchPage(p * PS, PS);
        if (my !== S.tok) return;
        const fresh = r.list.filter(s => !seen.has(s.stationuuid));
        fresh.forEach(s => seen.add(s.stationuuid));
        ranges[p] = [items.length, items.length + fresh.length]; items.push(...fresh); end = r.end;
      }
      show(p, true); hi = p;
      while (hi - lo + 1 > MAXP) drop(true);
      marks(); hearts();
    } catch {
      if (my !== S.tok) return;
      failed = true; bot.innerHTML = '<button class="retry">Réessayer</button>';
      bot.firstChild.onclick = () => { failed = false; bot.textContent = ""; check(); };
    } finally { busy = false; bot.classList.remove("ld"); }
  }
  function prev() {
    const h0 = gh(), p = lo - 1;
    show(p, false); lo = p; setSpacer(spacer - (gh() - h0));
    while (hi - lo + 1 > MAXP) drop(false);
    marks(); hearts();
  }
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; check(); }); } };
  function check() {
    if (my !== S.tok) return main.removeEventListener("scroll", onScroll);
    if (busy || failed) return;
    if (lo > 0 && near(top)) { prev(); requestAnimationFrame(check); }
    else if (near(bot) && (!end || ranges[hi + 1])) next().then(() => requestAnimationFrame(check));
  }
  main.addEventListener("scroll", onScroll, { passive: true });

  async function start() {
    const sk = skeleton(12, "grid"); el.insertBefore(sk, g);
    await next(); sk.remove();
    if (my !== S.tok) return;
    if (!items.length && end) el.replaceChildren(Object.assign(document.createElement("p"), { className: "msg", textContent: empty }));
    else requestAnimationFrame(check);
  }
  return { el, start };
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
  const my = ++S.tok; setNav("h");
  const h = new Date().getHours(), g = h < 5 || h >= 18 ? "Bonsoir" : h < 12 ? "Bonjour" : "Bon après-midi";
  view.innerHTML = `<h1>${g}</h1>`;
  const mix = [...S.favs.slice().reverse(), ...S.recent].filter((s, i, x) => x.findIndex(y => y.stationuuid === s.stationuuid) === i).slice(0, 8);
  if (mix.length) { const t = document.createElement("div"); t.className = "tiles"; mix.forEach((s, i) => t.appendChild(tile(s, mix, i))); view.appendChild(t); }
  if (S.recent.length) section("Écoutées récemment", grid(S.recent, "shelf"));
  const mine = REGION ? [`Ton pays · ${regionName()}`, `countrycode=${REGION}`] : ["Radios françaises", "country=France&countryExact=true"];
  [SHELVES[0], mine, ...SHELVES.slice(1)].forEach(([t, q]) => fillShelf(t, q, my));
  marks(); hearts();
}
async function browse() {
  const my = ++S.tok; setNav("b"); view.innerHTML = "<h1>Parcourir</h1>";
  const c = document.createElement("div"); c.className = "cats";
  GENRES.forEach(([n, t], i) => {
    const d = document.createElement("div"); d.className = "cat"; d.style.setProperty("--c", `hsl(${hue(n)} 70% 58%)`);
    d.innerHTML = `<b>${esc(n)}</b><small>Genre</small>`; d.onclick = () => nav("#/genre/" + encodeURIComponent(t)); c.appendChild(stagger(d, i));
  });
  section("Genres", c);
  const box = skeleton(8, "cats"); section("Pays", box);
  try {
    const d = (await api("/countries?hidebroken=true")).filter(x => x.stationcount > 0).sort((x, y) => y.stationcount - x.stationcount).slice(0, 60);
    if (my !== S.tok) return;
    const g = document.createElement("div"); g.className = "cats";
    d.forEach((x, i) => {
      const e = document.createElement("div"), name = clip(x.name, 60); e.className = "cat"; e.style.setProperty("--c", "#3a3a3a");
      e.innerHTML = `<span class="cc">${esc(clip(x.iso_3166_1 || "--", 3))}</span><b>${esc(name)}</b><small>${Number(x.stationcount) || 0} stations</small>`;
      e.onclick = () => nav("#/pays/" + encodeURIComponent(name)); g.appendChild(stagger(e, i));
    });
    box.replaceWith(g);
  } catch { box.replaceWith(Object.assign(document.createElement("p"), { className: "msg", textContent: "Impossible de charger les pays." })); }
}
function showList(title, q) {
  const my = ++S.tok; setNav("b");
  view.innerHTML = `<h1>${esc(title)}</h1>`;
  const p = pager((off, n) => loadPage(q, n, off), my);
  view.appendChild(p.el); p.start();
}
function library(keep) {
  ++S.tok; setNav("l", keep);
  view.innerHTML = "<h1>Favoris</h1>";
  S.favs.length
    ? view.appendChild(grid(S.favs))
    : view.insertAdjacentHTML("beforeend", '<p class="msg">Appuie sur le cœur d’une station pour la retrouver ici.</p>');
  marks(); hearts();
}
function searchPage() {
  ++S.tok; setNav("s");
  view.innerHTML = '<h1>Rechercher</h1><p class="msg">Tape le nom d’une station, un genre ou un pays.</p>';
  $("q").focus();
}
function search(v) {
  const my = ++S.tok; setNav("s");
  view.innerHTML = `<h1>Résultats pour « ${esc(v)} »</h1>`;
  const enc = encodeURIComponent(v);
  const p = pager(async (off, n) => {
    const r = await loadPage("name=" + enc, n, off);
    if (!off) r.list = [...r.list, ...(await load("tag=" + enc, 40))];
    return r;
  }, my, "Rien trouvé. Essaie un autre nom, un genre ou un pays.");
  view.appendChild(p.el); p.start();
}

async function shared(id) {
  history.replaceState(null, "", "#/"); home();
  try {
    const l = await api("/stations/byuuid/" + encodeURIComponent(id)), st = Array.isArray(l) && sanitize(l[0]);
    if (!st) throw 0;
    if (S.on) return play([st], 0);
    S.Q = [st]; S.qi = 0; S.cur = st; renderNow(); toast("Appuie sur lecture pour écouter " + st.name);
  } catch { toast("Station introuvable"); }
}

let timer;
$("q").oninput = e => {
  clearTimeout(timer); const v = e.target.value.trim();
  if (!v) return /^#\/recherche/.test(location.hash) ? nav("#/") : undefined;
  if (v.length < 2) return;
  timer = setTimeout(() => {
    history[/^#\/recherche\//.test(location.hash) ? "replaceState" : "pushState"](null, "", "#/recherche/" + encodeURIComponent(v));
    search(v);
  }, 350);
};
$("nH").onclick = $("hb").onclick = () => nav("#/");
$("nB").onclick = () => nav("#/parcourir");
$("nL").onclick = () => nav("#/favoris");
$("nS").onclick = () => nav("#/recherche");
addEventListener("hashchange", route);

function restore() {
  if (S.cur || !S.recent.length) return;
  S.Q = S.recent; S.qi = 0; S.cur = S.recent[0]; renderNow();
}
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
renderLib(); restore(); route();