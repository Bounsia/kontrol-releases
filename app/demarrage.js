"use strict";
// Kontrol by Bounsia — le téléphone : le thème, l'ouverture, l'écran Live, le Codex et les branchements.
// Chargé après app.js, dont il reprend les outils.

// ---------- démarrage ----------
/**
 * Le PC a été mis à jour : cette page est périmée. On la recharge une fois ;
 * si elle reste périmée après, on le dit au lieu de recharger en boucle.
 * Renvoie vrai quand la page est en train de se recharger.
 */
function followPcVersion(version, update) {
  $("pc-update").hidden = !update;
  $("pc-reload").hidden = true;
  if (typeof version !== "string" || version === PAGE_VERSION) return false;
  let already = null;
  try {
    already = sessionStorage.getItem(RELOADED_FOR_KEY);
    if (already !== version) sessionStorage.setItem(RELOADED_FOR_KEY, version);
  } catch {
    already = version; // pas de stockage : pas de recharge, donc pas de boucle
  }
  if (already !== version) {
    location.reload();
    return true;
  }
  $("pc-reload").hidden = false;
  return false;
}

// ---------- Thème choisi sur le PC (Réglages > Apparence) ----------
const THEME_KEYS = ["bg", "card", "card-press", "text", "muted", "accent", "accent-press", "track"];
const STATE_COLORS = [
  ["danger", "#c62828", "#ff6b6b"],
  ["danger-bg", "#fdecee", "#3a1424"],
  ["ok", "#1b8a5a", "#3ddc97"],
  ["warn", "#9a5b00", "#ffc857"],
];
const isColor = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

/** Applique le thème du PC, ou rend celui d'origine (`null`). Gardé pour le prochain démarrage. */
function applyPcTheme(theme) {
  const root = document.documentElement;
  const ok = theme && typeof theme === "object" && THEME_KEYS.every((k) => isColor(theme[k]));
  for (const k of THEME_KEYS) {
    if (ok) root.style.setProperty(`--${k}`, theme[k]);
    else root.style.removeProperty(`--${k}`);
  }
  // Les couleurs d'état ne sont pas dans le thème : on prend celles qui se
  // lisent sur son fond (clair ou sombre).
  const light = ok && theme.scheme === "light";
  for (const [k, onLight, onDark] of STATE_COLORS) {
    if (ok) root.style.setProperty(`--${k}`, light ? onLight : onDark);
    else root.style.removeProperty(`--${k}`);
  }
  // Boutons pleins : la couleur du thème du PC, telle quelle.
  if (ok) root.style.setProperty("--accent-fill", theme.accent);
  else root.style.removeProperty("--accent-fill");
  const scale = ok && Number(theme.scale) >= 0.8 && Number(theme.scale) <= 1.4 ? Number(theme.scale) : 1;
  root.style.fontSize = ok && scale !== 1 ? `${scale * 100}%` : "";
  root.style.colorScheme = ok ? (theme.scheme === "light" ? "light" : "dark") : "";
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    if (!meta.dataset.original) meta.dataset.original = meta.content;
    meta.content = ok ? theme.bg : meta.dataset.original;
  }
  try {
    if (ok) localStorage.setItem("kontrol.theme", JSON.stringify(theme));
    else localStorage.removeItem("kontrol.theme");
  } catch {}
  // Un thème ou une couleur gagnés avec les succès passent par-dessus.
  window.KontrolSucces?.paint();
}

// Clair / sombre / auto (suit l'iPhone), choisi dans Réglages.
const SCHEME_KEY = "kontrol.scheme";
function applyScheme(value) {
  const v = value === "light" || value === "dark" ? value : "auto";
  if (v === "auto") document.documentElement.removeAttribute("data-scheme");
  else document.documentElement.dataset.scheme = v;
  return v;
}
try {
  applyScheme(localStorage.getItem(SCHEME_KEY));
} catch {}
window.kontrolEco = {
  get: isEco,
  set(on) {
    try {
      if (on) localStorage.setItem(ECO_KEY, "1");
      else localStorage.removeItem(ECO_KEY);
    } catch {}
    document.documentElement.classList.toggle("eco", on);
    if (statusTimer) startStatusLoop();
  },
};
window.kontrolShowPending = showPending;

window.kontrolScheme = {
  get: () => document.documentElement.dataset.scheme ?? "auto",
  set(value) {
    const v = applyScheme(value);
    try {
      if (v === "auto") localStorage.removeItem(SCHEME_KEY);
      else localStorage.setItem(SCHEME_KEY, v);
    } catch {}
  },
};

try {
  const saved = JSON.parse(localStorage.getItem("kontrol.theme") || "null");
  if (saved) applyPcTheme(saved);
} catch {}

/** Ce que le téléphone peut allumer lui-même sur le PC (avec Face ID). */
let mayEnable = new Set();

/** Une fois déverrouillé : charge les modules activés sur le PC. */
function showLastKnown() {
  try {
    const last = JSON.parse(localStorage.getItem(LAST_KEY) || "null");
    if (!last || !Array.isArray(last.modules)) return;
    document.body.classList.toggle("simple", last.simple === true);
    modules = new Set(last.modules.filter((m) => typeof m === "string"));
    applyModules();
    window.kontrolTabsRefresh?.();
    window.kontrolHomeRender?.();
  } catch {}
}

function rememberLayout(simple) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ modules: [...modules], simple: simple === true }));
  } catch {}
}

async function enter() {
  showLastKnown();
  try {
    const { home_at, may_enable, modules: list, version, update, theme, layout, simple, lock_min } = await api("GET", "/api/modules");
    if ([5, 15, 30].includes(lock_min)) AUTO_LOCK_MS = lock_min * 60 * 1000;
    if (followPcVersion(version, update)) return;
    // Les anciens PC n'envoient pas de thème : on ne touche à rien.
    if (theme !== undefined) applyPcTheme(theme);
    // Le rangement choisi sur le PC (les anciens PC n'en envoient pas).
    if (layout && window.kontrolLayout?.receive(layout)) toast(t("layout.received"));
    // Le téléphone suit le mode du PC (les anciens PC n'en disent rien : avancé).
    document.body.classList.toggle("simple", simple === true);
    if (simple === true && typeof Gear !== "undefined") Gear.close();
    modules = new Set(list.map((m) => m.id));
    mayEnable = new Set(may_enable ?? []);
    window.kontrolHome?.learn(home_at);
    rememberLayout(simple);
    window.kontrolWhere?.know(home_at);
  } catch (e) {
    return handleError(e);
  }
  applyModules();
  window.kontrolTabsRefresh?.();
  window.kontrolHomeRender?.();
  // Une partie League à accepter n'attend pas : lue avant tout le reste.
  if (modules.has("league"))
    refreshLeague()
      .then(() => leaguePhase === "found" && (window.kontrolTabsGo?.($("league").dataset.tab), $("league").scrollIntoView({ block: "center" })))
      .catch(() => {});
  renderLaunchers();
  renderShortcuts();
  renderMixer();
  startStatusLoop();
  refreshSettingsCopy();
  refreshAlerts().catch((e) => handleError(e, { quiet: true }));
  loadExtras();
  flushQuickNotes().catch(() => {});
  showAlertCard();
  KontrolTips.refresh();
  window.kontrolEntered?.();
  window.kontrolLook?.entered().catch(() => {});
}

// ---------- Écran Live (live.js, commun avec le PC) ----------
let screenLock = null;

function dropScreenLock() {
  screenLock?.release().catch(() => {});
  screenLock = null;
}

/** L'écran du téléphone reste allumé pendant le live ; s'il refuse, rien ne casse. */
async function keepScreenOn() {
  try {
    screenLock = (await navigator.wakeLock?.request("screen")) ?? null;
  } catch {
    screenLock = null;
  }
}

window.openLive = () => {
  if (!session || !$("live").hidden) return;
  $("live").hidden = false;
  document.body.classList.add("live-open");
  for (const part of document.querySelectorAll("body > .top, body > main")) part.inert = true;
  keepScreenOn();
  Live.mount($("live"), { layout: "phone" });
  $("live").querySelector("button")?.focus({ preventScroll: true });
};

window.closeLive = () => {
  if ($("live").hidden) return;
  Live.unmount();
  $("live").hidden = true;
  document.body.classList.remove("live-open");
  for (const part of document.querySelectorAll("body > .top, body > main")) part.inert = false;
  dropScreenLock();
  const opener = $("stream-open-live");
  if (!opener.closest("[hidden]")) opener.focus({ preventScroll: true });
};

/** Le live vient de démarrer : l'écran Live s'ouvre tout seul, une fois par live. */
window.autoOpenLive = (s) => {
  if (!session || s?.prefs?.auto_live_screen !== true || s.live !== "live") return;
  if (!$("live").hidden || document.body.classList.contains("codex-open") || !$("scanner").hidden || document.querySelector("dialog[open]")) return;
  // Pas au milieu d'une saisie : on réessaie à la lecture suivante.
  if (document.activeElement?.matches("input, textarea, select")) return;
  const key = String(s.live_since);
  if (sessionStorage.getItem("kontrol.live.auto") === key) return;
  sessionStorage.setItem("kontrol.live.auto", key);
  window.openLive();
};

/** Une fiche du Codex (par exemple « clip ») : on quitte l'écran Live pour la lire. */
window.openGuide = (id) => {
  window.closeLive();
  openCodex(`codex.g.${id}.title`);
};

// ---------- Codex (le moteur est dans codex.js, commun avec le PC) ----------
const codexEnabled = () => modules;
const codexKnown = () => Boolean(session);

/** La carte d'un module sur le téléphone, si elle est affichée. */
function phoneCard(id) {
  const node = id === "system-status" ? $("status") : document.querySelector(`main [data-module="${id}"]`);
  const card = node?.closest("section") ?? node;
  return card && !card.closest("[hidden]") ? card : null;
}

/** Les actions sans danger qu'une fiche peut lancer. */
const DO_NOW = { power: '[data-power="lock"]', media: '[data-media="play_pause"]', mic: "#mic-toggle", "now-playing": "#np-toggle", timer: '[data-timer="5"]', "keep-awake": '[data-awake="1"]', clipboard: "#clip-get" };

/** Une fiche mène à la carte de son module ; un module éteint s'allume sur le PC. */
function codexActions(entry) {
  // Verrouillé, ou PC injoignable : le texte se lit, les boutons ne serviraient à rien.
  if (!entry.module || !session) return [];
  if (!modules.has(entry.module)) {
    if (netDown) return [];
    if (!mayEnable.has(entry.module)) return [el("span", { className: "detail", textContent: t("codex.enable_on_pc") })];
    const name = t(codexModuleKey(entry.module));
    const on = el("button", { type: "button", className: "pill small", textContent: t("codex.enable_now") });
    on.addEventListener("click", () =>
      press(on, async () => {
        if (!(await confirmFaceId("enable_module", name))) return;
        await api("POST", `/api/modules/${entry.module}/enable`);
        await enter();
        toast(t("codex.enabled", { name }));
        codexShow(entry.id);
      }),
    );
    return [on];
  }
  const card = phoneCard(entry.module);
  if (!card) return [];
  const b = el("button", { type: "button", className: "pill ghost small", textContent: t("codex.open_module") });
  b.addEventListener("click", () => {
    closeCodex();
    // Le focus suit (VoiceOver lit la carte), sans cadre : on ne la tape pas, on la lit.
    card.tabIndex = -1;
    card.focus({ preventScroll: true });
    window.kontrolTabsGo?.(card.dataset.tab);
    card.scrollIntoView({ block: "start" });
  });
  // « Faire maintenant » : appuie sur le vrai bouton, pour ce qui est sans danger.
  const real = DO_NOW[entry.module] && document.querySelector(DO_NOW[entry.module]);
  if (netDown || !real || real.closest("[hidden]")) return [b];
  const act = el("button", { type: "button", className: "pill small", textContent: t("codex.do_now", { what: (real.getAttribute("aria-label") || real.querySelector("span")?.textContent || real.textContent).trim() }) });
  act.addEventListener("click", () => real.click());
  return [act, b];
}

function openCodex(id) {
  $("codex").hidden = false;
  document.body.classList.add("codex-open");
  for (const part of document.querySelectorAll("body > .top, body > main")) part.inert = true;
  codexOpen();
  if (id) codexShow(id);
  else $("codex-q").focus();
}

function closeCodex() {
  $("codex").hidden = true;
  document.body.classList.remove("codex-open");
  for (const part of document.querySelectorAll("body > .top, body > main")) part.inert = false;
  $("codex-open").focus({ preventScroll: true });
}

/** Onglet Contrôle : toucher le titre d'une carte la replie. Gardé ici. */
const FOLD_KEY = "kontrol.folded";
function wireFolds() {
  let folded;
  try {
    folded = new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || "[]"));
  } catch {
    folded = new Set();
  }
  for (const head of document.querySelectorAll('main > section[data-tab="control"][id] > h2.section-title')) {
    const card = head.parentElement;
    head.classList.add("fold");
    head.tabIndex = 0;
    head.setAttribute("role", "button");
    const paint = () => {
      card.classList.toggle("folded", folded.has(card.id));
      head.setAttribute("aria-expanded", String(!folded.has(card.id)));
    };
    const toggle = () => {
      if (folded.has(card.id)) folded.delete(card.id);
      else folded.add(card.id);
      localStorage.setItem(FOLD_KEY, JSON.stringify([...folded]));
      paint();
    };
    head.addEventListener("click", toggle);
    head.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), toggle()));
    paint();
  }
}

/** Tirer la page vers le bas relit tout ce qui est à l'écran. */
function wirePull() {
  const ring = $("pull");
  let from = null;
  document.addEventListener("touchstart", (e) => (from = session && window.scrollY <= 0 && e.touches.length === 1 && !document.querySelector("dialog[open], .drawer.open") && !document.body.matches(".live-open, .codex-open, .gear-on") ? e.touches[0].clientY : null), { passive: true });
  document.addEventListener("touchmove", (e) => from != null && ring.classList.toggle("on", e.touches[0].clientY - from > 90 && window.scrollY <= 0), { passive: true });
  document.addEventListener("touchend", async () => {
    if (from == null || !ring.classList.contains("on")) return ring.classList.remove("on");
    from = null;
    ring.classList.add("go");
    haptic();
    searchAsked = 0;
    for (const id of Object.keys(readAt)) delete readAt[id];
    refreshVisible();
    renderLaunchers();
    renderShortcuts();
    renderMixer();
    await refreshStatus();
    ring.classList.remove("on", "go");
  });
}

/** Alerte touchée : après Face ID, on arrive sur la bonne carte. */
const ALERT_CARDS = { shutdown_soon: "autoshutdown-banner", macro_auto: "x-macros", clips_leaving: "x-clips", steam_big: "x-steam", away: "control", app_done: "x-tasks", app_closed: "x-tasks", gpu_hot: "x-gpu", disk_full: "x-disks", crash: "x-tasks", reminder: "x-notes", live_break: "x-stream", mic_muted: "x-mic", live_plan: "x-live-prep", record_low: "x-stream", internet_back: "x-network", task_done: "x-timer", dust: "x-sante" };
let alertCard = "";
function openFromAlert() {
  const fromUrl = location.hash.match(/^#alerte=([a-z_]{1,30})$/)?.[1];
  if (fromUrl) {
    alertCard = ALERT_CARDS[fromUrl] ?? "";
    history.replaceState(null, "", location.pathname);
  }
  navigator.serviceWorker?.addEventListener("message", (e) => {
    alertCard = ALERT_CARDS[e.data?.alerte] ?? "";
    if (session) showAlertCard();
  });
}
function showAlertCard() {
  const card = alertCard && document.getElementById(alertCard);
  alertCard = "";
  // Le PC va s'éteindre : « Annuler » tout de suite, sans attendre le prochain tour.
  if (card?.id === "autoshutdown-banner") return void (modules.has("autoshutdown") && refreshCountdown().catch((e) => handleError(e, { quiet: true })));
  if (!card || card.hidden) return;
  if (card.id === "x-sante") return window.kontrolSante.open();
  window.kontrolTabsGo?.(card.dataset.tab);
  card.classList.remove("folded");
  setTimeout(() => card.scrollIntoView({ block: "start" }), 50);
}

/** « Maintenir pour éteindre » : en option (Face ID et l'annulation restent). */
const wantsHold = () => localStorage.getItem("kontrol.hold") === "1";
window.kontrolWantsHold = wantsHold;

async function main() {
  // Affichée dans le cadre d'un autre site : on ne montre rien (il pourrait
  // faire toucher un bouton sans le dire).
  if (window.top !== window.self) return document.body.replaceChildren();
  const wrongScan = takeRestoreFromUrl();
  const link = takePairCodeFromUrl();
  localStorage.removeItem("kontrol.key"); // ancienne clé de la version d'essai
  try {
    await loadStrings();
  } catch (e) {
    // Sans textes, rien ne s'afficherait : un message écrit dans la page.
    $("boot-error").hidden = false;
    $("boot-retry").addEventListener("click", () => location.reload());
    return;
  }
  window.kontrolTabsStart?.();
  if (wrongScan) toast(t("copy.wrong_scan"), { duration: 10000 });

  for (const ev of ["pointerdown", "keydown"]) {
    document.addEventListener(ev, () => (lastTouch = Date.now()), { passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return stopStatusLoop();
    checkAutoLock();
    if (session) {
      // Le téléphone rend le verrou d'écran quand la page est cachée.
      if (document.body.classList.contains("live-open")) keepScreenOn();
      renderLaunchers();
      renderShortcuts();
      renderMixer();
      // Autorisation changée dans les Réglages, alerte reçue : la carte suit.
      refreshAlerts().catch((e) => handleError(e, { quiet: true }));
      startStatusLoop();
    } else if (me && !$("locked").hidden) {
      prepare();
    }
  });
  $("unlock").addEventListener("click", unlock);
  $("qn-form").addEventListener("submit", keepQuickNote);
  $("codex-open").addEventListener("click", () => openCodex());
  $("codex-close").addEventListener("click", closeCodex);
  document.addEventListener("keydown", (e) => {
    // Échap ferme d'abord une fenêtre ouverte (Face ID, confirmation), elle seule.
    if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
    if (!$("codex").hidden) closeCodex();
    else window.closeLive();
  });
  document.querySelectorAll("[data-power]").forEach((btn) =>
    // Éteindre et redémarrer : bouton à maintenir, puis Face ID.
    ["shutdown", "restart"].includes(btn.dataset.power)
      ? holdButton(btn, () => power(btn.dataset.power, btn), wantsHold)
      : btn.addEventListener("click", () => power(btn.dataset.power, btn)),
  );
  document.querySelectorAll("[data-media]").forEach((btn) =>
    btn.addEventListener("click", () =>
      press(btn, async () => {
        const r = await callModule("media", btn.dataset.media);
        // Couper le son se défait. Le PC dit l'état réel : « Annuler » le remet
        // comme avant, même si quelqu'un a touché au son entre-temps.
        if (btn.dataset.media === "mute") {
          if (typeof r?.muted === "boolean") undoable(t(r.muted ? "undo.sound_off" : "undo.sound_on"), () => callModule("media", "set_mute", { muted: !r.muted }));
          else undoable(t("undo.mute"), () => callModule("media", "mute"));
        }
        if (btn.dataset.media.startsWith("volume_") && Number.isFinite(r?.volume)) toast(t("media.volume_now", { n: r.volume }), { duration: 2000 });
      }),
    ),
  );
  $("panic").addEventListener("click", () => panicOn($("panic")));
  // Un message se ferme en le touchant (son bouton garde son action).
  $("toast").addEventListener("click", (e) => !e.target.closest("button, details") && ($("toast").hidden = true));
  $("offline-retry").addEventListener("click", (e) => press(e.currentTarget, refreshStatus));
  $("clip-paste").addEventListener("click", () =>
    press($("clip-paste"), () => {
      $("clip-text").value = "";
      return clipSend();
    }),
  );
  wireFolds();
  const title = $("twt-title");
  const countTitle = () => ($("twt-count").textContent = `${title.value.length} / 140`);
  title.addEventListener("input", countTitle);
  title.addEventListener("focus", countTitle);
  $("mbt-full").addEventListener("click", () => {
    const on = document.body.classList.toggle("chat-full");
    $("mbt-full").setAttribute("aria-pressed", String(on));
    $("mbt-full").textContent = t(on ? "megabox.shrink" : "megabox.enlarge");
  });
  wirePull();
  openFromAlert();
  $("power-cancel").addEventListener("click", cancelPower);
  $("autoshutdown-cancel").addEventListener("click", () =>
    press($("autoshutdown-cancel"), async () => {
      await callModule("autoshutdown", "cancel");
      $("autoshutdown-banner").hidden = true;
      toast(t("autoshutdown.phone_cancelled"));
    }),
  );
  $("clip-text").addEventListener("input", refreshClipOpen);
  $("league-accept").addEventListener("click", () => answerMatch(true));
  $("league-decline").addEventListener("click", () => answerMatch(false));
  $("copy-send").addEventListener("click", () => openScanner().catch((e) => handleError(e)));
  $("scanner-cancel").addEventListener("click", stopScanner);
  $("pair-scan").addEventListener("click", () => scanPairing().catch((e) => handleError(e)));
  $("screen-capture").addEventListener("click", () => press($("screen-capture"), screenCapture));
  $("screen-again").addEventListener("click", () => press($("screen-again"), screenCapture));
  $("screen-share").addEventListener("click", () => press($("screen-share"), screenShare));
  $("files-clear").addEventListener("click", () => {
    for (const li of $("files-progress").querySelectorAll(".sent, .failed")) li.remove();
    $("files-clear").hidden = true;
  });
  $("screen-off").addEventListener("click", () => press($("screen-off"), screenOff));
  $("files-pick").addEventListener("click", () => $("files-input").click());
  $("files-offer-yes").addEventListener("click", (e) => press(e.currentTarget, () => receiveOffer()));
  $("files-offer-save").addEventListener("click", () => saveReceived().catch((e) => handleError(e)));
  $("files-offer-no").addEventListener("click", async () => {
    const offer = currentOffer;
    clearOffer();
    if (offer) await callModule("files", "outbox_dismiss", { id: offer.id }).catch(() => {});
  });
  $("files-input").addEventListener("change", () => sendFiles([...$("files-input").files]));
  $("search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    $("search-input").blur();
    runSearch();
  });
  $("mixer-output").addEventListener("change", mixerOutput);
  $("mixer-refresh").addEventListener("click", () => press($("mixer-refresh"), renderMixer));
  $("clip-send").addEventListener("click", () => press($("clip-send"), clipSend));
  $("clip-get").addEventListener("click", () => press($("clip-get"), clipGet));
  $("clip-open").addEventListener("click", () => press($("clip-open"), clipOpen));
  $("panic-off").addEventListener("click", () => panicOff($("panic-off")));
  $("alerts-enable").addEventListener("click", () => alertsEnable($("alerts-enable")));
  $("alerts-test").addEventListener("click", () => alertsTest($("alerts-test")));
  $("alerts-stop").addEventListener("click", () => alertsStop($("alerts-stop")));

  // Le service worker affiche aussi une page Kontrol quand le PC ne répond
  // pas (Tailscale coupé) : on l'installe dès l'ouverture, pas seulement
  // avec les alertes.
  navigator.serviceWorker?.register("./sw.js", { scope: "./" }).catch(() => {});

  try {
    me = await loadIdentity();
    // « À la maison », n'importe qui peut envoyer un tel lien : un téléphone
    // déjà relié demande avant de changer de PC.
    if (link?.home && me && !(await confirmSheet("new_pc"))) window.kontrolHome.undo();
    else if (link && !(await pair(link.code))) return;
    me = await loadIdentity();
    if (!me) return showPairing();
    showLock();
  } catch (e) {
    handleError(e);
  }
}

// Démarre une fois tous les scripts chargés (extras.js vient après).
document.addEventListener("DOMContentLoaded", main, { once: true });
