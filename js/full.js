const full = $("full"), viz = $("viz"), vx = viz.getContext("2d"), vm = $("vm");
const NB = 48, bars = new Float32Array(NB), colCache = new Map();
let raf = 0, bass = 0, mid = 0, hi = 0, kick = 0, lastT = 0, lastBeat = 0, hp = 0, vh = 25, vs = 60, vmsg = "";
const hist = new Float32Array(40);

function logoColor(st) {
  return new Promise(res => {
    const id = st.stationuuid, fb = { h: hue(st.name), s: 55 };
    if (colCache.has(id)) return res(colCache.get(id));
    const done = c => { colCache.set(id, c); res(c); };
    if (!st.favicon) return done(fb);
    const im = new Image(); im.crossOrigin = "anonymous"; im.referrerPolicy = "no-referrer";
    im.onerror = () => done(fb);
    im.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 32;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(im, 0, 0, 32, 32);
        const d = x.getImageData(0, 0, 32, 32).data, w = new Float32Array(36), sa = new Float32Array(36);
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 200) continue;
          const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, df = mx - mn;
          if (!df) continue;
          const s = df / (1 - Math.abs(2 * l - 1));
          if (l > .92 || l < .08 || s < .25) continue;
          let h = mx === r ? ((g - b) / df) % 6 : mx === g ? (b - r) / df + 2 : (r - g) / df + 4;
          h = (h * 60 + 360) % 360;
          const k = Math.floor(h / 10) % 36, wt = s * (1 - Math.abs(2 * l - 1));
          w[k] += wt; sa[k] += wt * s;
        }
        let best = -1, bs = 0;
        for (let k = 0; k < 36; k++) { const sc = w[(k + 35) % 36] + w[k] * 2 + w[(k + 1) % 36]; if (sc > bs) { bs = sc; best = k; } }
        if (best >= 0 && bs > 4) return done({ h: best * 10 + 5, s: Math.round(Math.min(90, Math.max(45, sa[best] / w[best] * 100))) });
      } catch { }
      done(fb);
    };
    im.src = st.favicon;
  });
}

async function renderFull() {
  const c = S.cur; if (!c) return;
  $("fcv").innerHTML = cover(c); $("fn").textContent = c.name;
  $("fs").textContent = [freq(c), sub(c)].filter(Boolean).join(" · ");
  const col = await logoColor(c); if (S.cur !== c) return;
  vh = col.h; vs = col.s; full.style.setProperty("--lh", col.h); full.style.setProperty("--ls", col.s);
}

function frame(now) {
  raf = 0; if (!full.classList.contains("open")) return;
  const playing = S.on && !audio.paused, sp = playing ? spectrum() : null;
  for (let k = 0; k < NB; k++) {
    let v = 0;
    if (sp) {
      const a = Math.floor(2 * Math.pow(95, k / NB)), b = Math.max(a + 1, Math.floor(2 * Math.pow(95, (k + 1) / NB)));
      for (let j = a; j < b; j++) v = Math.max(v, sp[j]);
      v = Math.min(1, Math.pow(v / 255, 1.6) * (1 + k / NB * .6));
    } else if (playing) {
      const f = 1 - k / NB;
      v = Math.min(1, (.2 + .5 * Math.abs(Math.sin(now / 260 + k * .55)) * (.6 + .4 * Math.sin(now / 900 + k * .2))) * (1 - k / NB * .5) + .25 * Math.max(0, Math.sin(now / 230)) * f);
    }
    bars[k] += (v - bars[k]) * (v > bars[k] ? .55 : .12);
  }
  const avg = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += bars[k]; return s / (b - a); };
  const dt = Math.min(64, now - (lastT || now)); lastT = now;
  const e = sp ? (sp[0] + sp[1] + sp[2] + sp[3]) / 1020 : 0;
  let avgE = 0; for (let k = 0; k < hist.length; k++) avgE += hist[k]; avgE /= hist.length;
  hist[hp] = e; hp = (hp + 1) % hist.length;
  if (playing && now - lastBeat > 230) {
    if (sp ? (e > .3 && e > avgE * 1.2 + .03) : now - lastBeat > 500) { kick = sp ? Math.min(1, .65 + (e - avgE) * 3) : .85; lastBeat = now; }
  }
  kick = playing ? kick * Math.exp(-dt / 130) : 0;
  bass += (avg(0, 8) - bass) * .3;
  const punch = Math.max(kick, Math.min(1, bass * .5));
  mid += (avg(8, 28) - mid) * .25; hi += (avg(28, NB) - hi) * .25;
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  full.style.setProperty("--bass", calm ? 0 : punch.toFixed(3));
  full.style.setProperty("--mid", calm ? 0 : mid.toFixed(3));
  full.style.setProperty("--hi", calm ? 0 : hi.toFixed(3));

  const w = viz.clientWidth, h = viz.clientHeight, d = devicePixelRatio || 1;
  if (w && h) {
    if (viz.width !== Math.round(w * d) || viz.height !== Math.round(h * d)) { viz.width = Math.round(w * d); viz.height = Math.round(h * d); }
    vx.setTransform(d, 0, 0, d, 0, 0); vx.clearRect(0, 0, w, h);
    const g = vx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, `hsl(${vh} ${Math.min(95, vs + 20)}% 42%)`); g.addColorStop(1, `hsl(${vh + 35} 95% 68%)`);
    vx.fillStyle = g;
    const gap = 4, bw = Math.max(2, (w - gap * (NB - 1)) / NB);
    for (let k = 0; k < NB; k++) {
      const bh = Math.max(3, bars[k] * h), x = k * (bw + gap);
      vx.beginPath(); vx.roundRect ? vx.roundRect(x, h - bh, bw, bh, bw / 2) : vx.rect(x, h - bh, bw, bh); vx.fill();
    }
  }
  const msg = !playing ? "" : sp ? "" : "Visualiseur simulé : ce flux bloque l’analyse audio";
  if (msg !== vmsg) vm.textContent = vmsg = msg;
  raf = requestAnimationFrame(frame);
}

let idleT = 0;
function wake() {
  full.classList.remove("idle");
  clearTimeout(idleT);
  if (full.classList.contains("open")) idleT = setTimeout(() => full.classList.add("idle"), 3000);
}
function openFull() {
  if (!S.cur) return toast("Choisis d’abord une station");
  if (!history.state?.full) history.pushState({ full: 1 }, "");   /* le bouton retour ferme la vue */
  full.classList.add("open"); full.setAttribute("aria-hidden", "false"); $("fc").focus({ preventScroll: true });
  wake();
  if (!raf) raf = requestAnimationFrame(frame);
}
function hideFull() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  clearTimeout(idleT); full.classList.remove("idle", "open"); full.setAttribute("aria-hidden", "true");
}
function closeFull() { hideFull(); if (history.state?.full) history.back(); }
full.addEventListener("pointermove", wake);
full.addEventListener("pointerdown", wake);
document.addEventListener("keydown", () => { if (full.classList.contains("open")) wake(); });
$("ex").onclick = openFull;
document.querySelector(".np").addEventListener("click", e => { if (!e.target.closest(".like")) openFull(); });
$("fc").onclick = closeFull;
$("ff").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : full.requestFullscreen?.())?.catch?.(() => { });
$("fl").onclick = () => S.cur && toggleFav(S.cur);
$("fprev").onclick = () => step(-1); $("fnext").onclick = () => step(1); $("fpp").onclick = toggle;
document.addEventListener("keydown", e => { if (e.key === "Escape" && full.classList.contains("open") && !document.fullscreenElement) closeFull(); });

if (history.state?.full) history.replaceState(null, "");
addEventListener("popstate", () => {
  const want = !!history.state?.full, open = full.classList.contains("open");
  if (!want && open) hideFull(); else if (want && !open && S.cur) openFull();
});

let sy = 0, dy = 0, t0 = 0, drag = false;
const fm = full.querySelector(".fm");
full.addEventListener("touchstart", e => {
  if (e.touches.length !== 1 || !full.classList.contains("open")) return;
  drag = fm.scrollTop <= 0; sy = e.touches[0].clientY; dy = 0; t0 = performance.now();
}, { passive: true });
full.addEventListener("touchmove", e => {
  if (!drag) return;
  if (fm.scrollTop > 0) { drag = false; return; }
  dy = Math.max(0, e.touches[0].clientY - sy);
  full.style.transition = "none";
  full.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy, 400) / 4000})`;
  full.style.opacity = 1 - Math.min(dy / 500, .6);
}, { passive: true });
const endDrag = () => {
  if (!drag) return; drag = false;
  const fast = dy / Math.max(1, performance.now() - t0) > .6;
  full.style.transition = full.style.transform = full.style.opacity = "";
  if (dy > 140 || (dy > 50 && fast)) closeFull();
};
full.addEventListener("touchend", endDrag);
full.addEventListener("touchcancel", endDrag);

$("fsh").onclick = async () => {
  if (!S.cur) return;
  const url = location.href.split("#")[0] + "#/station/" + encodeURIComponent(S.cur.stationuuid);
  try {
    if (navigator.share) await navigator.share({ title: S.cur.name, text: "Écoute " + S.cur.name + " sur World Radio", url });
    else { await navigator.clipboard.writeText(url); toast("Lien copié"); }
  } catch (e) { if (e.name !== "AbortError") toast("Impossible de partager"); }
};