const vol = $("vol"), tm = $("tmenu");
const aP = $("a");
let audio = aP;
let aC = null, ctx = null, an = null;
let tEnd = 0, tTimer = 0, fadeTok = 0, playTok = 0, muted = false;
let retry = 0, retryT = 0, retrying = false, lost = false, failedTok = 0;
const MAX_RETRY = 3;
const corsOk = new Map();
const fd = new Uint8Array(256);
S.on = false;
S.real = false;

const canFade = (() => { const v = aP.volume; aP.volume = .5; const ok = aP.volume === .5; aP.volume = v; return ok; })();
const target = () => vol.value / 100;
const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const setMuted = b => { muted = b; aP.muted = b; if (aC) aC.muted = b; };

function giveUp(msg, canResume) {
  clearTimeout(retryT); retry = 0; retrying = false; lost = !!canResume; S.on = false;
  document.body.classList.remove("pl"); audio.volume = target();
  if (S.cur) $("ns").textContent = sub(S.cur);
  toast(msg);
}
function reconnect() {
  if (!S.on || !S.cur || failedTok === playTok) return;
  failedTok = playTok; clearTimeout(retryT);
  if (!navigator.onLine) return giveUp("Hors ligne : la lecture reprendra au retour du réseau", true);
  if (retry >= MAX_RETRY) return giveUp("Flux indisponible : " + S.cur.name);
  const n = ++retry; retrying = true;
  document.body.classList.remove("pl");
  $("ns").textContent = `Reconnexion… (${n}/${MAX_RETRY})`;
  retryT = setTimeout(() => { if (S.on && S.cur) start(true); }, 800 * 2 ** (n - 1));
}
addEventListener("online", () => { if (lost && S.cur) { lost = false; toast("Réseau retrouvé, reconnexion…"); start(); } });

function bind(a) {
  a.onplaying = () => {
    if (a !== audio) return;
    retry = 0; retrying = false; lost = false; clearTimeout(retryT);
    if (a === aC && S.cur) corsOk.set(S.cur.url_resolved, true);
    if (!S.on) return;
    document.body.classList.add("pl"); if (S.cur) $("ns").textContent = sub(S.cur);
  };
  a.onpause = () => { if (a === audio && (a.ended || !S.on)) document.body.classList.remove("pl"); };
  a.onwaiting = () => { if (a === audio && S.on && !retrying) $("ns").textContent = "Connexion au flux…"; };
  a.onended = () => { if (a === audio && S.on) reconnect(); };
  a.onerror = () => {
    if (a !== audio || !S.cur || !S.on) return;
    if (a === aC && corsOk.get(S.cur.url_resolved) !== true) { corsOk.set(S.cur.url_resolved, false); start(true); return; }
    const code = a.error && a.error.code;
    if (code === 3 || code === 4) return giveUp("Format de flux non lisible par ce navigateur : " + S.cur.name);
    reconnect();
  };
}
bind(aP);

function graph() {
  if (aC) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  try {
    ctx = new AC(); an = ctx.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = .78;
    aC = new Audio(); aC.crossOrigin = "anonymous"; aC.preload = "none";
    ctx.createMediaElementSource(aC).connect(an); an.connect(ctx.destination);
    aC.volume = target(); aC.muted = muted; bind(aC);
    return true;
  } catch { aC = null; return false; }
}

function spectrum() {
  if (audio !== aC || !an || audio.paused) return null;
  an.getByteFrequencyData(fd); return fd;
}

function fade(to, ms) {
  const my = ++fadeTok;
  if (!canFade || !ms) { audio.volume = to; return Promise.resolve(true); }
  const from = audio.volume, t0 = performance.now();
  return new Promise(res => {
    const tick = now => {
      if (my !== fadeTok) return res(false);
      const k = Math.min(1, (now - t0) / ms);
      audio.volume = Math.max(0, Math.min(1, from + (to - from) * ease(k)));
      k < 1 ? requestAnimationFrame(tick) : res(true);
    };
    requestAnimationFrame(tick);
  });
}

async function start(auto) {
  const my = ++playTok; fadeTok++; S.on = true; lost = false; retrying = false; clearTimeout(retryT);
  if (!auto) retry = 0;
  const url = S.cur.url_resolved;
  const cors = corsOk.get(url) !== false && graph();
  const next = cors ? aC : aP, prev = cors ? aP : aC;
  if (prev && prev.getAttribute("src")) { prev.pause(); prev.removeAttribute("src"); prev.load(); }
  audio = next; S.real = cors; audio.muted = muted;
  audio.volume = canFade ? 0 : target();
  audio.src = url;
  if (cors && ctx.state === "suspended") ctx.resume().catch(() => { });
  try { await audio.play(); }
  catch (e) {
    if (my !== playTok) return;
    if (cors) { corsOk.set(url, false); return start(true); }
    if (e && e.name === "NotAllowedError") return giveUp("Appuie sur lecture pour démarrer");
    if (e && e.name === "NotSupportedError") return giveUp("Format de flux non lisible par ce navigateur : " + S.cur.name);
    return reconnect();
  }
  if (my === playTok) fade(target(), 800);
}

async function stopSmooth(ms = 500) {
  clearTimeout(retryT); retry = 0; retrying = false; lost = false;
  S.on = false; document.body.classList.remove("pl");
  if ((await fade(0, ms)) && !S.on) audio.pause();
}

async function toggle() {
  if (!S.cur) return toast("Choisis d’abord une station");
  S.on && (!audio.paused || retrying) ? stopSmooth() : start();
}

async function play(list, i) {
  const my = ++playTok, wasOn = S.on && !audio.paused, prevId = S.cur && S.cur.stationuuid;
  S.Q = list; S.qi = i; S.cur = list[i];
  S.recent = [S.cur, ...S.recent.filter(r => r.stationuuid !== S.cur.stationuuid)].slice(0, 12); store.set("recent", S.recent);
  renderNow();
  if (!(wasOn && prevId === S.cur.stationuuid)) api("/url/" + encodeURIComponent(S.cur.stationuuid)).catch(() => { });
  if (wasOn) { document.body.classList.remove("pl"); if (!(await fade(0, 260)) || my !== playTok) return; }
  start();
}

function step(d) { if (S.Q.length) play(S.Q, (S.qi + d + S.Q.length) % S.Q.length); }

function renderNow() {
  const c = S.cur;
  $("nc").outerHTML = cover(c).replace('class="cv', 'id="nc" class="cv');
  $("nn").textContent = c.name; $("ns").textContent = sub(c); $("fq").textContent = freq(c) || "LIVE";
  $("nl").dataset.h = c.stationuuid; $("fl").dataset.h = c.stationuuid; document.title = c.name + " · World Radio";
  marks(); hearts(); renderLib(); renderFull();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: c.name, artist: c.country || "Radio", artwork: c.favicon ? [{ src: c.favicon }] : [] });
    const ms = navigator.mediaSession;
    ms.setActionHandler("previoustrack", () => step(-1)); ms.setActionHandler("nexttrack", () => step(1));
    ms.setActionHandler("play", () => { if (!(S.on && !audio.paused)) start(); });
    ms.setActionHandler("pause", () => stopSmooth());
  }
}

function renderVol() {
  const v = muted ? 0 : +vol.value;
  vol.style.setProperty("--v", v + "%");
  $("vi").setAttribute("href", v === 0 ? "#i-vol-off" : v < 45 ? "#i-vol-low" : "#i-vol-high");
  $("mute").title = v === 0 ? "Réactiver le son" : "Muet";
}
vol.oninput = () => { fadeTok++; setMuted(false); audio.volume = target(); store.set("vol", +vol.value); renderVol(); };
const volBy = d => { vol.value = Math.min(100, Math.max(0, +vol.value + d)); vol.oninput(); toast("Volume " + vol.value + " %"); };
$("mute").onclick = () => {
  if (muted || +vol.value === 0) { setMuted(false); if (+vol.value === 0) { vol.value = 50; audio.volume = .5; } } else setMuted(true);
  renderVol();
};
vol.value = Math.min(100, Math.max(0, +store.get("vol", 70) || 0)); aP.volume = target(); renderVol();

$("pp").onclick = toggle; $("pv").onclick = () => step(-1); $("nx").onclick = () => step(1);
$("nl").onclick = () => S.cur && toggleFav(S.cur);

function tmRender() {
  tm.innerHTML = [15, 30, 45, 60, 90].map(m => `<button data-m="${m}">${m} minutes</button>`).join("") + (tEnd ? '<button data-m="0">Annuler le minuteur</button>' : "");
  tm.querySelectorAll("button").forEach(b => b.onclick = () => { setTimer(+b.dataset.m); tm.classList.remove("open"); });
}
function setTimer(m) {
  clearInterval(tTimer);
  if (!m) { tEnd = 0; $("tl").textContent = ""; return toast("Minuteur annulé"); }
  tEnd = Date.now() + m * 6e4; toast("La radio s’arrêtera dans " + m + " min");
  const tick = () => {
    const s = Math.max(0, Math.round((tEnd - Date.now()) / 1000));
    $("tl").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    if (!s) { clearInterval(tTimer); tEnd = 0; $("tl").textContent = ""; stopSmooth(4000); toast("Minuteur terminé"); }
  };
  tick(); tTimer = setInterval(tick, 1000);
}
$("tm").onclick = e => { e.stopPropagation(); tmRender(); tm.classList.toggle("open"); };
document.addEventListener("click", e => { if (!tm.contains(e.target)) tm.classList.remove("open"); });

document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target, tag = t.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || t.isContentEditable) return;
  const k = e.key, big = $("full").classList.contains("open");
  if (k === " ") { if (tag === "BUTTON") return; e.preventDefault(); toggle(); }
  else if (k === "ArrowRight") step(1);
  else if (k === "ArrowLeft") step(-1);
  else if ((k === "ArrowUp" || k === "ArrowDown") && (big || e.shiftKey)) { e.preventDefault(); volBy(k === "ArrowUp" ? 5 : -5); }
  else if (k === "m" || k === "M") $("mute").click();
  else if (k === "f" || k === "F") S.cur && toggleFav(S.cur);
  else if (k === "/") { e.preventDefault(); $("q").focus(); }
});