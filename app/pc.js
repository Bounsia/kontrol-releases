"use strict";
// Kontrol by Bounsia — le téléphone : l'état du PC, l'alimentation, les boutons, le son, l'écran.
// Chargé après app.js, dont il reprend les outils.

// ---------- état du PC ----------
function formatBytes(bytes) {
  const lang = document.documentElement.lang;
  const gb = (bytes / 1024 ** 3).toLocaleString(lang, { maximumFractionDigits: 1 });
  return `${gb} ${lang === "fr" ? "Go" : "GB"}`;
}

let seenAt = 0;
let downWhy = "";
function showOffline(offline) {
  $("offline").hidden = !offline;
  document.body.classList.toggle("pc-down", offline && Boolean(session));
  if (!offline) seenAt = Date.now();
  else {
    // La cause la plus probable, et l'heure de ce qui est affiché dessous.
    $("offline-why").textContent = t(downWhy ? `link.down_${downWhy}` : "status.offline");
    $("offline-since").hidden = !seenAt;
    if (seenAt) $("offline-since").textContent = t("status.last_seen", { time: new Date(seenAt).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" }) });
  }
}

async function refreshSystem() {
  const s = await callModule("system-status", "snapshot");
  $("host").textContent = s.host_name ? `· ${s.host_name}` : "";
  $("cpu").textContent = `${Math.round(s.cpu_percent)} %`;
  $("cpu-bar").style.width = `${s.cpu_percent}%`;
  $("mem").textContent = `${Math.round(s.memory_percent)} %`;
  $("mem-bar").style.width = `${s.memory_percent}%`;
  $("mem-detail").textContent = t("status.memory_detail", {
    used: formatBytes(s.memory_used_bytes),
    total: formatBytes(s.memory_total_bytes),
  });
}

async function refreshCountdown() {
  const a = await callModule("autoshutdown", "status");
  showWhenDone(a.when_done);
  const counting = a.state === "countdown";
  $("autoshutdown-banner").hidden = !counting;
  if (counting) {
    $("autoshutdown-text").textContent = t(a.dry_run ? "autoshutdown.phone_try" : a.asked ? "autoshutdown.phone_asked" : "autoshutdown.phone_countdown", { s: a.seconds_left });
  }
  window.kontrolLater?.(a);
}

/** Ce que lit chaque tour, carte par carte : l'une en panne n'arrête pas les autres. */
const STATUS_PARTS = {
  "system-status": async () => {
    await refreshSystem();
    await window.kontrolGears?.look();
  },
  panic: async () => ($("panic-banner").hidden = !(await callModule("panic", "status")).active),
  files: async () => {
    await refreshOffer();
    await refreshSearch();
  },
  league: () => refreshLeague(),
};

let statusRound = null;

/** Un seul tour à la fois : sur un réseau lent, ils ne s'empilent pas. */
function refreshStatus() {
  statusRound ??= statusOnce().finally(() => (statusRound = null));
  return statusRound;
}

async function statusOnce() {
  // L'écran Live lit le PC lui-même. Pendant un live ou un enregistrement, il
  // compte comme un appui : un live dure des heures, l'appli ne se verrouille
  // pas dessous. Fini, le verrouillage reprend : 5 min sans toucher l'écran,
  // l'appli se verrouille et ferme l'écran Live (son verrou d'écran avec).
  const quietly = (e) => handleError(e, { quiet: true });
  const live = document.body.classList.contains("live-open");
  if (live && Live.onAir()) lastTouch = Date.now();
  checkAutoLock();
  if (!session) return;
  // Le compte à rebours d'extinction passe en premier, même sur l'écran Live :
  // il ne laisse que quelques secondes.
  if (modules.has("autoshutdown")) await refreshCountdown().catch(quietly);
  else $("autoshutdown-banner").hidden = $("later-banner").hidden = true;
  if (live && session && !netDown) window.kontrolAsk?.look().catch(() => {});
  if (live || !session) return;
  if (!netDown) {
    openBatch();
    const reads = [
      ...Object.entries(STATUS_PARTS).filter(([id]) => modules.has(id)).map(([, fn]) => fn().catch(quietly)),
      // Seulement les cartes de l'onglet ouvert. Le stream, lui, est toujours
      // suivi : l'écran Live s'ouvre tout seul quand le live démarre.
      refreshExtras((id) => id === "stream" || cardOnPage(id)),
      refreshMixer(),
    ];
    sendBatch();
    await Promise.all(reads);
  } else {
    // PC injoignable : une seule question suffit pour savoir s'il est revenu.
    const probe = Object.keys(STATUS_PARTS).find((id) => modules.has(id));
    if (!modules.has("autoshutdown")) await (probe ? STATUS_PARTS[probe]() : refreshExtras()).catch(quietly);
  }
  if (session) showOffline(netDown);
}

// ---------- League of Legends : accepter la partie ----------
// En file d'attente, on regarde chaque seconde (une partie trouvée ne laisse
// que quelques secondes) ; le reste du temps, au rythme normal de l'appli.
let leagueTimer = null;
let leaguePhase = "";

function showLeague({ phase, answer }) {
  const found = phase === "ready_check" && answer === "waiting";
  if (found && leaguePhase !== "found") haptic();
  leaguePhase = found ? "found" : phase;
  $("league-card").classList.toggle("found", found);
  $("league-actions").hidden = !found;
  const key = phase === "ready_check" ? `league.answer_${answer}` : `league.phase_${phase}`;
  $("league-state").textContent = t(key);
  // La file laisse environ 10 secondes : une barre montre ce qu'il reste.
  if (!found) leagueFoundAt = 0;
  else leagueFoundAt ||= Date.now();
  $("league-bar").hidden = !found;
  if (found) $("league-left").style.width = `${Math.max(0, 100 - (Date.now() - leagueFoundAt) / 100)}%`;
}
let leagueFoundAt = 0;

async function refreshLeague() {
  clearTimeout(leagueTimer);
  const s = await callModule("league", "status");
  showLeague(s);
  if ((s.phase === "queue" || s.phase === "ready_check") && document.visibilityState === "visible") {
    leagueTimer = setTimeout(() => refreshLeague().catch((e) => handleError(e, { quiet: true })), 1000);
  }
}

async function answerMatch(accept) {
  const btn = $(accept ? "league-accept" : "league-decline");
  await press(btn, async () => {
    await callModule("league", accept ? "accept" : "decline");
    showLeague({ phase: "ready_check", answer: accept ? "accepted" : "declined" });
  });
}

// Mesures seulement quand l'écran est regardé : zéro charge sinon.
function startStatusLoop() {
  stopStatusLoop();
  if (document.visibilityState !== "visible") return;
  refreshStatus();
  statusTimer = setInterval(refreshStatus, isEco() ? ECO_STATUS_EVERY_MS : STATUS_EVERY_MS);
}
function stopStatusLoop() {
  clearTimeout(leagueTimer);
  clearInterval(statusTimer);
  statusTimer = null;
}

// ---------- alimentation ----------
async function power(action, button) {
  if ((action === "shutdown" || action === "restart") && !(await confirmFaceId(action))) return;
  await press(button, async () => {
    const r = await callModule("power", action);
    if (action === "lock") toast(t("action.lock.done"));
    if (action === "sleep") toast(t("action.sleep.done"));
    if (action === "shutdown" || action === "restart") {
      powerCountdown(action, r.in_seconds);
    }
  });
}

// Le PC s'éteint : le compte à rebours et « Annuler » prennent tout l'écran,
// aucun autre message ne peut les remplacer.
let powerTimer = null;
let powerWatch = 0;
let powerWatching = false;

function hidePowerCountdown() {
  clearInterval(powerTimer);
  powerTimer = null;
  powerWatch++;
  $("power-banner").hidden = true;
}

function powerCountdown(action, seconds) {
  const end = Date.now() + seconds * 1000;
  const paint = () => {
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    $("power-text").textContent = t(`action.${action}.pending`, { s: left });
    if (left === 0 && !powerWatching) watchPower(action).catch(() => {});
  };
  clearInterval(powerTimer);
  powerWatching = false;
  $("power-cancel").textContent = t("action.cancel");
  paint();
  $("power-banner").hidden = false;
  powerTimer = setInterval(paint, 500);
}

/** Après le compte à rebours : le PC s'éteint-il vraiment ? Tant qu'il répond,
 *  on dit ce qui le retient ; quand il se tait, on ne jure pas qu'il est éteint. */
async function watchPower(action) {
  clearInterval(powerTimer);
  powerWatching = true;
  const mine = ++powerWatch;
  const step = window.kontrolPowerWait ?? 3000;
  const tell = (text) => ($("power-text").textContent = text);
  tell(t("closing.wait"));
  $("power-cancel").textContent = t("livend.close");
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, step));
    if (mine !== powerWatch) return;
    let s;
    try {
      s = await callModule("power", "closing");
    } catch {
      if (mine === powerWatch) tell(t(action === "restart" ? "closing.restarting" : "closing.silent"));
      return;
    }
    if (mine !== powerWatch) return;
    // Windows prend toujours quelques secondes : rien d'inquiétant avant 12.
    if (i < 3) continue;
    const b = s.blockers?.[0];
    const names = (s.blockers ?? []).map((x) => x.name).join(", ");
    tell(b ? t(`closing.${b.why}`, { name: b.why === "open" ? names : b.name }) : t("closing.still"));
  }
}

async function cancelPower() {
  if (powerWatching) {
    powerWatching = false;
    return hidePowerCountdown();
  }
  await press($("power-cancel"), async () => {
    await callModule("power", "cancel");
    hidePowerCountdown();
    toast(t("action.cancel.done"));
  });
}

// ---------- mode panique ----------
async function panicOn(button) {
  if (!(await confirmSheet("panic"))) return;
  await press(button, async () => {
    await callModule("panic", "activate");
    $("panic-banner").hidden = false;
    undoable(t("panic.on.done"), async () => {
      await callModule("panic", "deactivate");
      $("panic-banner").hidden = true;
    });
  });
}

async function panicOff(button) {
  if (!(await confirmFaceId("panic_off"))) return;
  await press(button, async () => {
    await callModule("panic", "deactivate");
    $("panic-banner").hidden = true;
    toast(t("panic.off.done"));
  });
}

// ---------- « Éteins quand c'est fini » ----------
function showWhenDone(armed) {
  const b = $("when-done");
  b.hidden = armed === undefined; // PC plus ancien
  b.setAttribute("aria-pressed", String(armed === true));
  b.querySelector("span").textContent = t(armed ? "when_done.stop" : "when_done.button");
}
$("when-done").addEventListener("click", () =>
  press($("when-done"), async () => {
    const on = $("when-done").getAttribute("aria-pressed") !== "true";
    const { armed } = await callModule("autoshutdown", on ? "when_done" : "when_done_stop");
    showWhenDone(armed);
    toast(t(armed ? "when_done.armed" : "when_done.stopped"), armed ? { duration: 9000 } : {});
  }),
);

// ---------- lanceurs ----------
const FIRST_KEY = "kontrol.launch.first";
const firstButton = () => localStorage.getItem(FIRST_KEY);
function launcherMenu(from, b) {
  Commun.openMenu(
    from,
    [
      b.id === firstButton()
        ? { label: t("launcher.first_off"), icon: "star", run: () => (localStorage.removeItem(FIRST_KEY), renderLaunchers()) }
        : { label: t("launcher.first_on"), icon: "star", run: () => (localStorage.setItem(FIRST_KEY, b.id), renderLaunchers()) },
      window.kontrolHomePin && { label: t("hometiles.pin"), icon: "home", run: () => window.kontrolHomePin(`launcher:${b.id}`) },
    ],
    b.label,
  );
}

async function renderLaunchers() {
  if (!modules.has("launcher")) return;
  try {
    const { buttons } = await callModule("launcher", "list");
    window.kontrolPinnable?.("launcher", buttons);
    const first = firstButton();
    buttons.sort((a, b) => (b.id === first) - (a.id === first));
    const list = $("launcher-list");
    list.replaceChildren();
    for (const b of buttons) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tile";
      if (b.icon) btn.append(Commun.icon(b.icon));
      else btn.innerHTML = '<svg><use href="#i-launch"/></svg>';
      Commun.dress(btn, b.color);
      // Appui long : le mettre en premier, ou sur l'accueil.
      Commun.longPress(btn, () => launcherMenu(btn, b));
      const label = document.createElement("span");
      label.textContent = b.label;
      const sub = document.createElement("span");
      sub.className = "sub";
      sub.textContent = b.programs.map((p) => p.replace(/\.(exe|lnk|url|bat|cmd)$/i, "")).join(" · ");
      btn.append(label, sub);
      btn.addEventListener("click", () =>
        press(btn, async () => {
          await callModule("launcher", "run", { id: b.id });
          toast(t("launcher.done", { label: b.label }));
        }),
      );
      list.append(btn);
    }
    $("launcher-empty").hidden = buttons.length > 0;
  } catch (e) {
    handleError(e, { quiet: true });
  }
}

// ---------- affichage selon les modules activés ----------
function showPairing() {
  session = null;
  hideApp();
  // Plus relié : on oublie la disposition gardée pour l'ouverture rapide.
  try {
    localStorage.removeItem(LAST_KEY);
  } catch {}
  clearInterval(prepareTimer);
  $("locked").hidden = true;
  $("pair-needed").hidden = false;
  $("pair-scan").hidden = false;
  // Ouvert depuis l'icône de l'écran d'accueil : elle a sa propre mémoire,
  // séparée de Safari. On explique quoi faire si le PC a déjà un téléphone.
  $("pair-icon-hint").hidden = !navigator.standalone;
}

// ---------- raccourcis clavier ----------
function comboLabel(keys) {
  return keys.map((k) => (strings[`key.${k}`] ?? k.toUpperCase())).join(" + ");
}

async function renderShortcuts() {
  if (!modules.has("shortcuts")) return;
  try {
    const { shortcuts } = await callModule("shortcuts", "list");
    const list = $("shortcut-list");
    list.replaceChildren();
    for (const s of shortcuts) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tile";
      btn.innerHTML = '<svg><use href="#i-keys"/></svg>';
      const label = document.createElement("span");
      label.textContent = s.label;
      const sub = document.createElement("span");
      sub.className = "sub";
      sub.textContent = s.display ?? comboLabel(s.keys);
      btn.append(label, sub);
      btn.addEventListener("click", () =>
        press(btn, async () => {
          await callModule("shortcuts", "press", { id: s.id });
          toast(t("shortcuts.done", { label: s.label }));
        }),
      );
      list.append(btn);
    }
    $("shortcut-empty").hidden = shortcuts.length > 0;
  } catch (e) {
    handleError(e, { quiet: true });
  }
}

// ---------- table de mixage ----------
// Pendant qu'on glisse un curseur, un seul envoi à la fois par appli : la
// dernière position part dès que le précédent est arrivé.
const mixerPending = new Map();

/** Écart minimum entre deux envois d'un curseur (10 par seconde au plus). */
const SLIDER_GAP_MS = 100;

async function mixerPump(app) {
  const p = mixerPending.get(app);
  if (p.busy) return;
  p.busy = true;
  while (p.value !== undefined) {
    const volume = p.value;
    p.value = undefined;
    const started = Date.now();
    try {
      await callModule("mixer", "set_volume", { app, volume });
    } catch (e) {
      handleError(e, { quiet: true });
    }
    // 10 envois par seconde au plus ; la dernière valeur part toujours.
    const left = SLIDER_GAP_MS - (Date.now() - started);
    if (left > 0 && p.value !== undefined) await new Promise((r) => setTimeout(r, left));
  }
  p.busy = false;
}

function mixerVolume(app, volume) {
  if (!mixerPending.has(app)) mixerPending.set(app, { busy: false, value: undefined });
  mixerPending.get(app).value = volume;
  mixerPump(app);
}

const MIX_PINS = "kontrol.mixer.pins";
function mixerPins() {
  try {
    const v = JSON.parse(localStorage.getItem(MIX_PINS) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function mixerRow(ch) {
  const row = document.createElement("div");
  row.className = "mix";
  row.classList.toggle("is-muted", ch.muted);
  const name = ch.id === "master" ? t("mixer.master") : ch.id === "system" ? t("mixer.system") : ch.name;

  const mute = document.createElement("button");
  mute.type = "button";
  mute.className = "mix-mute";
  const paint = () => {
    mute.classList.toggle("muted", ch.muted);
    row.classList.toggle("is-muted", ch.muted);
    mute.innerHTML = `<svg><use href="#${ch.muted ? "i-mute" : "i-vol-up"}"/></svg>`;
    mute.setAttribute("aria-label", t(ch.muted ? "mixer.unmute" : "mixer.mute", { name }));
  };
  paint();
  mute.addEventListener("click", async () => {
    haptic();
    const wanted = !ch.muted;
    try {
      await callModule("mixer", "set_mute", { app: ch.id, muted: wanted });
      ch.muted = wanted;
      paint();
    } catch (e) {
      handleError(e);
    }
  });

  const label = document.createElement("span");
  label.className = "mix-name";
  label.textContent = name;

  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "100";
  slider.value = String(Math.round(ch.volume * 100));
  slider.setAttribute("aria-label", t("mixer.volume_of", { name }));
  const value = document.createElement("span");
  value.className = "mix-value";
  value.textContent = `${slider.value} %`;
  for (const ev of ["pointerdown", "input", "change"]) slider.addEventListener(ev, () => (mixerHeld = Date.now()));
  slider.addEventListener("input", () => {
    value.textContent = `${slider.value} %`;
    mixerVolume(ch.id, Number(slider.value) / 100);
  });

  // − et + : 5 % à la fois, pour un réglage juste sans viser le curseur.
  const nudge = (sign, key, delta) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mix-step";
    b.textContent = sign;
    b.setAttribute("aria-label", t(key, { name }));
    b.addEventListener("click", () => {
      slider.value = String(Number(slider.value) + delta);
      slider.dispatchEvent(new Event("input"));
      haptic();
    });
    return b;
  };
  const line = document.createElement("div");
  line.className = "mix-line";
  line.append(nudge("−", "mixer.less", -5), slider, nudge("+", "mixer.more", 5));
  row.append(mute, label, line, value);
  if (ch.active) label.append(Object.assign(document.createElement("small"), { className: "mix-live", textContent: t("mixer.playing") }));
  if (ch.id !== "master" && ch.id !== "system") {
    // Toucher le nom : garder cette appli en haut.
    label.addEventListener("click", () => {
      const pins = mixerPins();
      const on = pins.includes(ch.id);
      Commun.openMenu(label, [{ label: t(on ? "mixer.unpin" : "mixer.pin"), icon: "star", run: () => (localStorage.setItem(MIX_PINS, JSON.stringify(on ? pins.filter((x) => x !== ch.id) : [...pins, ch.id])), renderMixer()) }], name);
    });
    label.classList.toggle("pinned", mixerPins().includes(ch.id));
  }
  return row;
}

// ---------- mode vocal, casque / enceintes, limite du soir ----------
let mixLimit = null;
const toTime = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
function renderMixExtras(all) {
  const { voice, pair, limit, limited, headphones, outputs = [] } = all;
  // PC plus ancien : ces boutons n'existent pas là-bas.
  $("mix-voice").hidden = voice === undefined;
  $("mix-more").hidden = !limit;
  if (!limit) return;
  mixLimit = limit;
  $("mix-voice").setAttribute("aria-pressed", String(voice));
  $("mix-voice").textContent = t(voice ? "mixer.voice_off" : "mixer.voice");
  $("mix-swap").hidden = pair.length !== 2;
  $("limit-now").hidden = !limited;
  $("limit-text").textContent = t("mixer.limit_now", { max: limit.max });
  // PC plus ancien : il ne connaît pas « Pas au casque ».
  $("limit-ears-row").hidden = !limit.on || limit.skip_headphones === undefined;
  $("limit-ears-now").hidden = !(limit.on && limit.skip_headphones);
  $("limit-ears-now").textContent = t(headphones === true ? "mixer.ears_yes" : headphones === false ? "mixer.ears_no" : "mixer.ears_unknown");
  window.kontrolQuotidien?.volumes("mixer", $("mixer-list"), Boolean(all.can_restore), renderMixer);
  window.kontrolOutputName?.(outputs);
  // Un réglage en cours de choix n'est pas écrasé.
  if (document.activeElement?.closest("#mix-more")) return;
  for (const [i, id] of ["pair-a", "pair-b"].entries()) $(id).replaceChildren(new Option(t("mixer.pair_none"), ""), ...outputs.map((o) => new Option(o.name, o.id, false, o.id === pair[i])));
  $("limit-on").checked = limit.on;
  $("limit-form").hidden = !limit.on;
  $("limit-from").value = toTime(limit.from);
  $("limit-to").value = toTime(limit.to);
  $("limit-max").value = limit.max;
  $("limit-ears").checked = limit.skip_headphones === true;
}
function wireMixExtras() {
  $("mix-voice").addEventListener("click", () => press($("mix-voice"), async () => {
    const r = await callModule("mixer", "voice_mode");
    renderMixExtras(r);
    toast(t(r.voice ? "mixer.voice_done" : "mixer.voice_back"));
    await renderMixer();
  }));
  $("mix-swap").addEventListener("click", () => press($("mix-swap"), async () => {
    const { name } = await callModule("mixer", "swap_output");
    toast(t("mixer.output_done", { name }));
    await renderMixer();
  }));
  $("limit-lift").addEventListener("click", () => press($("limit-lift"), async () => {
    await callModule("mixer", "limit_lift");
    $("limit-now").hidden = true;
    toast(t("mixer.limit_lifted"));
  }));
  for (const id of ["pair-a", "pair-b"]) $(id).addEventListener("change", () => {
    const pair = [$("pair-a").value, $("pair-b").value];
    // Il en faut deux, différentes ; sinon le bouton disparaît.
    const ok = pair[0] && pair[1] && pair[0] !== pair[1];
    if (!ok && pair.some(Boolean)) return;
    callModule("mixer", "set_pair", { pair: ok ? pair : [] }).then(() => ($("mix-swap").hidden = !ok), handleError);
  });
  const minutes = (id, old) => {
    const [h, m] = $(id).value.split(":").map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : old;
  };
  for (const id of ["limit-on", "limit-from", "limit-to", "limit-max", "limit-ears"]) $(id).addEventListener("change", async () => {
    if (!mixLimit) return;
    const next = { on: $("limit-on").checked, from: minutes("limit-from", mixLimit.from), to: minutes("limit-to", mixLimit.to), max: Math.min(100, Math.max(5, Math.round(Number($("limit-max").value) || mixLimit.max))), ...(mixLimit.skip_headphones === undefined ? {} : { skip_headphones: $("limit-ears").checked }) };
    $("limit-form").hidden = !next.on;
    try {
      await callModule("mixer", "set_limit", next);
      mixLimit = next;
      // Ce que Windows dit de la sortie, relu avec le nouveau choix.
      if (id === "limit-ears" || id === "limit-on") renderMixExtras(await callModule("mixer", "list"));
    } catch (e) {
      handleError(e);
    }
  });
}
wireMixExtras();

async function renderMixer(soft = false) {
  if (!modules.has("mixer")) return;
  try {
    const all = await callModule("mixer", "list");
    const { master, apps, outputs } = all;
    renderMixExtras(all);
    // Même liste, mêmes niveaux : on ne touche à rien (un appui en cours reste).
    const now = JSON.stringify([master, apps, outputs]);
    if (Date.now() - mixerHeld < 3000 && soft) return;
    if (soft && now === mixerApps) return;
    mixerApps = now;
    const list = $("mixer-list");
    // Épinglées d'abord, puis celles qui font du son, puis les autres.
    const pinned = mixerPins();
    const rank = (a) => (pinned.includes(a.id) ? 0 : a.active ? 1 : 2);
    list.replaceChildren(mixerRow(master), ...[...apps].sort((a, b) => rank(a) - rank(b)).map(mixerRow));
    const select = $("mixer-output");
    select.replaceChildren(...outputs.map((o) => new Option(o.name, o.id, o.default, o.default)));
    select.disabled = outputs.length < 2;
  } catch (e) {
    handleError(e, { quiet: true });
  }
}

let mixerAt = 0;
let mixerApps = "";
let mixerHeld = 0;
/** Une appli lancée après coup apparaît toute seule ; jamais pendant un glissement. */
async function refreshMixer() {
  if (!modules.has("mixer") || !$("mixer").getClientRects().length) return;
  if (Date.now() - mixerAt < 5000 || Date.now() - mixerHeld < 3000) return;
  mixerAt = Date.now();
  await renderMixer(true);
}

async function mixerOutput() {
  const select = $("mixer-output");
  select.disabled = true;
  try {
    await callModule("mixer", "set_output", { id: select.value });
    toast(t("mixer.output_done", { name: select.selectedOptions[0]?.textContent ?? "" }));
  } catch (e) {
    handleError(e);
  }
  // Les applis et le volume général suivent la nouvelle sortie.
  await renderMixer();
}

// ---------- écran du PC ----------
function clearScreen() {
  $("screen-image").removeAttribute("src");
  $("screen-view").hidden = true;
  $("screen-frame").classList.remove("zoomed");
}

let screenWanted = null;
async function screenCapture() {
  const { image, screen = 0, screens = 1, black } = await callModule("screen", "capture", screenWanted == null ? {} : { screen: screenWanted });
  $("screen-image").src = image;
  // Plusieurs écrans : on choisit lequel regarder.
  $("screen-pick").replaceChildren(
    ...(screens > 1 ? [...Array(screens).keys()] : []).map((n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip-btn";
      b.textContent = t("screen.number", { n: n + 1 });
      b.setAttribute("aria-pressed", String(n === screen));
      b.addEventListener("click", () => {
        screenWanted = n;
        press(b, screenCapture);
      });
      return b;
    }),
  );
  $("screen-black").hidden = !black;
  $("screen-share").hidden = !navigator.canShare;
  $("screen-time").textContent = t("screen.taken_at", {
    time: new Date().toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  });
  $("screen-view").hidden = false;
}

async function screenShare() {
  const blob = await (await fetch($("screen-image").src)).blob();
  const file = new File([blob], "kontrol-ecran.jpg", { type: "image/jpeg" });
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    if (e.name !== "AbortError") throw e;
  }
}

async function screenOff() {
  await callModule("screen", "off");
  toast(t("screen.off_done"));
}
