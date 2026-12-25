"use strict";
// Kontrol by Bounsia — le téléphone : les alertes du PC et le presse-papiers.
// Chargé après app.js, dont il reprend les outils.

// ---------- Alertes (notifications du PC, même téléphone verrouillé) ----------
// L'iPhone ne reçoit de notifications que dans Kontrol ouvert depuis son
// icône de l'écran d'accueil (iOS 16.4 ou plus récent) : dans Safari, la
// carte l'explique, sans bouton. Android les reçoit aussi dans le navigateur. Un PC sans le module Alertes n'a pas de
// carte : rien ne lui est demandé.
const ALERTS_GUIDE = "codex.g.alerts_icon.title";

const isStandalone = () => navigator.standalone === true || window.matchMedia?.("(display-mode: standalone)")?.matches === true;
const isAndroid = () => phoneKind() === "android";
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** L'état de la carte : safari, unsupported, denied, off ou on. */
function alertsMode({ standalone, android, supported, permission, subscribed, local }) {
  if (!standalone && !android) return "safari";
  if (!supported) return "unsupported";
  if (permission === "denied") return "denied";
  return subscribed && permission === "granted" && local ? "on" : "off";
}

/** Ce que le téléphone sait de lui-même : l'autorisation, et s'il est abonné. */
async function alertsLocal() {
  if (!pushSupported()) return { permission: "default", local: false };
  let local = false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    local = Boolean(reg && (await reg.pushManager.getSubscription()));
  } catch {
    local = false;
  }
  return { permission: Notification.permission, local };
}

async function refreshAlerts() {
  if (!modules.has("alerts")) return;
  const info = await callModule("alerts", "get");
  const env = { standalone: isStandalone(), android: isAndroid(), supported: pushSupported(), subscribed: info?.subscribed === true, ...(await alertsLocal()) };
  const mode = alertsMode(env);
  let history = [];
  if (mode === "on" && info.history_len > 0) history = (await callModule("alerts", "history")).history ?? [];
  // Verrouillée entre-temps : rien ne s'affiche.
  if (session) {
    showAlerts(mode, history);
    showSnooze(info?.snooze ?? 0);
    window.kontrolAsked?.(info);
  }
}

// ---------- « Ne pas me déranger », pour un moment ----------
let snoozeTimer = null;
function showSnooze(secs) {
  clearTimeout(snoozeTimer);
  const on = secs > 0;
  $("alerts-snooze").textContent = t(on ? "alerts.snooze_stop" : "alerts.snooze");
  $("alerts-snooze").dataset.on = on ? "1" : "";
  $("alerts-snooze-state").hidden = !on;
  if (!on) return;
  const until = new Date(Date.now() + secs * 1000).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
  $("alerts-snooze-state").textContent = t("alerts.snooze_until", { time: until });
  snoozeTimer = setTimeout(() => showSnooze(0), Math.min(secs * 1000, 2 ** 31 - 1));
}

$("alerts-snooze").addEventListener("click", () => {
  const button = $("alerts-snooze");
  const set = (minutes) => press(button, async () => showSnooze((await callModule("alerts", "snooze", { minutes })).snooze ?? 0));
  if (button.dataset.on) return set(0);
  Commun.openMenu(button, [30, 60, 120, 240, 480].map((m) => ({ label: m < 60 ? t("alerts.snooze_min", { n: m }) : t("alerts.snooze_h", { n: m / 60 }), icon: "moon", run: () => set(m) })), t("alerts.snooze"));
});

function alertRow(n) {
  const at = Number(n.at);
  const when = at > 0
    ? new Date(at * 1000).toLocaleString(document.documentElement.lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "";
  const li = el(
    "li",
    { className: "task alert-row" },
    el(
      "div",
      { className: "task-info" },
      el("span", { className: "task-name", textContent: String(n.title ?? "") }),
      el("span", { className: "sub", textContent: String(n.body ?? "") }),
    ),
    el("span", { className: "sub alert-when", textContent: when }),
  );
  // Appui long : régler cette alerte. Un accès suspect ne se coupe jamais d'ici.
  if (n.kind && n.kind !== "suspect" && strings[`alerts.kind.${n.kind}`]) {
    Commun.longPress(li, (at) => tuneMenu(at, n.kind));
    const more = el("button", { type: "button", className: "note-del", textContent: "…" });
    more.setAttribute("aria-label", t("alerts.tune"));
    more.addEventListener("click", () => tuneMenu(more, n.kind));
    li.append(more);
  }
  return li;
}

function tuneMenu(at, kind) {
  const name = t(`alerts.kind.${kind}`);
  const tune = (how) => () =>
    callModule("alerts", "tune", { kind, how }).then(
      () => toast(t(`alerts.tuned.${how}`, { name }), how === "normal" ? {} : { duration: 8000, action: { label: t("undo.label"), run: tune("normal") } }),
      handleError,
    );
  Commun.openMenu(at, [
    { label: t("alerts.tune.tonight"), icon: "moon", run: tune("tonight") },
    { label: t("alerts.tune.less"), icon: "bell", run: tune("less") },
    { label: t("alerts.tune.off"), icon: "archive", danger: true, run: tune("off") },
    { label: t("alerts.tune.normal"), icon: "refresh", run: tune("normal") },
  ], name);
}

// ---------- « Pendant ton absence » : trois lignes, après Face ID ----------
const AWAY_KEY = "kontrol.away";
const leftNow = () => session && localStorage.setItem(AWAY_KEY, String(Math.floor(Date.now() / 1000)));
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leftNow());
async function showAway() {
  const since = Number(localStorage.getItem(AWAY_KEY) || 0);
  leftNow();
  $("away").hidden = true;
  if (!since || !modules.has("alerts") || !session) return;
  const { history = [] } = await callModule("alerts", "history");
  const missed = history.filter((n) => Number(n.at) > since);
  if (!missed.length || !session) return;
  $("away-list").replaceChildren(...missed.slice(0, 3).map((n) => el("li", { textContent: `${new Date(n.at * 1000).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" })} · ${n.title}` })));
  $("away-more").textContent = missed.length > 3 ? t("away.more", { n: missed.length - 3 }) : "";
  $("away").hidden = false;
}
$("away-ok").addEventListener("click", () => ($("away").hidden = true));

function showAlerts(mode, history = []) {
  $("alerts-card").dataset.mode = mode;
  const state = { on: "alerts.state_on", off: "alerts.state_off", denied: "alerts.state_denied" }[mode];
  $("alerts-state").hidden = !state;
  $("alerts-state").textContent = state ? t(state) : "";
  const note = isAndroid()
    ? { unsupported: "alerts.android_unsupported", denied: "alerts.android_denied", off: "alerts.android_hint", on: "alerts.android_battery" }[mode]
    : { safari: "alerts.safari_only", unsupported: "alerts.unsupported", denied: "alerts.denied", off: "alerts.hint_off" }[mode];
  $("alerts-note").hidden = !note;
  $("alerts-note").textContent = note ? t(note) : "";
  $("alerts-guide").replaceChildren(...(!isAndroid() && ["safari", "unsupported", "denied"].includes(mode) ? [codexLink(ALERTS_GUIDE)] : []));
  $("alerts-enable").hidden = mode !== "off";
  $("alerts-on").hidden = mode !== "on";
  $("alerts-history").replaceChildren(...history.map(alertRow));
  $("alerts-empty").hidden = mode !== "on" || history.length > 0;
}

function clearAlerts() {
  $("alerts-history").replaceChildren();
  $("alerts-empty").hidden = true;
}

/** Demande l'autorisation d'iOS. Appelée dans le toucher lui-même : après
 *  un await, l'iPhone ne la pose plus. Les vieux Safari répondent par rappel. */
function askPermission() {
  return new Promise((resolve) => {
    try {
      const p = Notification.requestPermission(resolve);
      if (p && typeof p.then === "function") p.then(resolve, () => resolve(Notification.permission));
    } catch {
      resolve(Notification.permission);
    }
  });
}

const sameKey = (a, b) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

/** Abonne ce téléphone avec la clé publique du PC ; une erreur du navigateur devient un message. */
async function pushSubscribe(vapidPublic) {
  try {
    const key = B64.decode(vapidPublic);
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    const reg = await navigator.serviceWorker.ready;
    // Un abonnement fait avec une autre clé (PC réinstallé) est refusé par
    // l'iPhone : on le retire d'abord.
    const old = await reg.pushManager.getSubscription();
    if (old && !sameKey(old.options?.applicationServerKey, key)) await old.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    return sub.toJSON();
  } catch (e) {
    throw new KontrolError("alerts.subscribe_failed", isAndroid() ? "error.alerts.android_failed" : "error.alerts.subscribe_failed", String(e?.name ?? ""));
  }
}

function alertsEnable(button) {
  const asked = askPermission(); // tout de suite, dans le geste
  return press(button, async () => {
    const permission = await asked;
    if (permission !== "granted") return refreshAlerts();
    // La clé est relue : le PC a pu la recréer depuis l'ouverture de la carte.
    const { vapid_public: vapid } = await callModule("alerts", "get");
    const subscription = await pushSubscribe(vapid);
    await callModule("alerts", "subscribe", { subscription, lang: document.documentElement.lang === "fr" ? "fr" : "en" });
    toast(t("alerts.enabled"));
    await refreshAlerts();
  });
}

function alertsTest(button) {
  return press(button, async () => {
    try {
      await callModule("alerts", "test");
      toast(t("alerts.test_sent"));
    } finally {
      // Abonnement expiré (« gone ») : le PC l'a effacé, la carte le montre.
      setTimeout(() => refreshAlerts().catch((e) => handleError(e, { quiet: true })), 1500);
    }
  });
}

function alertsStop(button) {
  return press(button, async () => {
    await callModule("alerts", "unsubscribe");
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await (await reg?.pushManager.getSubscription())?.unsubscribe();
    } catch {
      // Le PC n'enverra plus rien : l'abonnement du téléphone peut rester.
    }
    toast(t("alerts.stopped"));
    await refreshAlerts();
  });
}

// ---------- presse-papiers et liens ----------
const LINK = /^https?:\/\/\S+$/i;

function refreshClipOpen() {
  $("clip-open").hidden = !LINK.test($("clip-text").value.trim());
}

async function clipSend() {
  let text = $("clip-text").value;
  if (!text) {
    // Champ vide : on prend le presse-papiers du téléphone (l'iPhone
    // affiche une bulle « Coller » pour demander l'accord).
    try {
      text = (await navigator.clipboard?.readText()) ?? "";
    } catch {
      text = "";
    }
    $("clip-text").value = text;
    refreshClipOpen();
  }
  if (!text) return toast(t("clipboard.empty_phone"), { error: true });
  await callModule("clipboard", "send_text", { text });
  toast(t("clipboard.sent"));
}

/** Copie dans le téléphone un texte que le PC est en train d'envoyer. */
async function copyFromPc(request) {
  // Safari n'autorise la copie que pendant le geste : on lui donne une
  // promesse tout de suite, remplie quand le PC répond.
  let copied = false;
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": request.then((text) => new Blob([text], { type: "text/plain" })) }),
      ]);
      copied = true;
    }
  } catch {
    copied = false;
  }
  return copied;
}

async function clipGet() {
  const request = callModule("clipboard", "get_text").then((r) => r.text ?? "");
  const copied = await copyFromPc(request);
  const text = await request;
  $("clip-text").value = text;
  refreshClipOpen();
  if (!text) return toast(t("clipboard.empty_pc"));
  toast(t(copied ? "clipboard.copied" : "clipboard.received"));
}

async function clipOpen() {
  await callModule("clipboard", "open_link", { url: $("clip-text").value.trim() });
  toast(t("clipboard.opened"));
}
