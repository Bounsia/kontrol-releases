"use strict";
// Kontrol by Bounsia — le téléphone hors ligne : ce qui attend le PC.
// Chargé après app.js, dont il reprend les outils.
//
// Si le PC ne répond pas, quelques actions sans risque sont gardées sur ce
// téléphone (10 au plus, 7 jours au plus). Jamais une action qui éteint,
// ferme, efface ou demande Face ID. Éteint par défaut (Réglages du téléphone),
// sauf une note, gardée si on répond oui.
// Une note part toute seule pendant 24 h ; le reste (verrouiller, un texte, un
// message, une case cochée) pendant 10 minutes : plus tard, ce serait une
// surprise. Après, ou si la réponse s'est perdue en route, il faut un appui.
const PENDING_KEY = "kontrol.pending";
const PENDING_ON_KEY = "kontrol.pending.on";
const PENDING_OK = new Set(["power.lock", "notes.add", "notes.toggle", "clipboard.send_text", "message.show"]);
const PENDING_MAX = 10;
const PENDING_SOON_MS = 10 * 60 * 1000;
const PENDING_DAY_MS = 24 * 3600 * 1000;
const PENDING_KEEP_MS = 7 * PENDING_DAY_MS;
let flushing = false;

const pendingKind = (p) => `${p.module}.${p.action}`;
const pendingId = (p) => p.id ?? `${pendingKind(p)}.${p.at}`;
function pendingList() {
  try {
    const list = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    return Array.isArray(list) ? list.filter((p) => p && Date.now() - p.at < PENDING_KEEP_MS && PENDING_OK.has(pendingKind(p))) : [];
  } catch {
    return [];
  }
}
function savePending(list) {
  if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(0, PENDING_MAX)));
  else localStorage.removeItem(PENDING_KEY);
  showPending();
}
/** Pourquoi elle ne part pas toute seule : « doubt », « old », ou rien. */
function pendingWhy(p) {
  if (p.sent) return "doubt";
  return Date.now() - p.at < (pendingKind(p) === "notes.add" ? PENDING_DAY_MS : PENDING_SOON_MS) ? "" : "old";
}
const changePending = (p, change) => savePending(pendingList().flatMap((x) => (pendingId(x) !== pendingId(p) ? [x] : change ? [{ ...x, ...change }] : [])));

/** Garde une action et renvoie la phrase qui dit ce qui s'est passé. */
function queuePending(module, action, args = {}) {
  const list = pendingList();
  const same = list.find((p) => p.module === module && p.action === action && JSON.stringify(p.args) === JSON.stringify(args));
  // Cocher puis décocher : il n'y a plus rien à faire.
  if (same && action === "toggle" && !same.sent) {
    changePending(same, null);
    return "pending.undone";
  }
  if (same) return "pending.already";
  if (list.length >= PENDING_MAX) throw new KontrolError("pending.full", "pending.full");
  savePending([...list, { id: `${Date.now()}.${Math.random()}`, module, action, args, at: Date.now() }]);
  return "pending.kept";
}

/** Le PC ne répond pas : garde l'action si c'est permis (et le dit par une
 *  erreur « net.queued »), ou propose de garder la note. */
function keepForLater(module, action, args) {
  if (!PENDING_OK.has(`${module}.${action}`)) return;
  if (localStorage.getItem(PENDING_ON_KEY) === "1") throw new KontrolError("net.queued", queuePending(module, action, args ?? {}));
  if (`${module}.${action}` !== "notes.add") return;
  toast(t("pending.offer"), {
    duration: 12000,
    action: {
      label: t("pending.keep"),
      run: () => {
        try {
          toast(t(queuePending(module, action, args)));
          if ($("notes-input").value === args.text) $("notes-input").value = "";
          $("notes-msg").textContent = "";
        } catch (e) {
          handleError(e);
        }
      },
    },
  });
}

/** Envoie une action gardée : « sent », « stop » (plus de liaison) ou « refused ». */
async function sendPending(p) {
  // Marquée avant de partir : si la réponse se perd, elle ne repart pas seule.
  changePending(p, { sent: true });
  try {
    await api("POST", `/api/call/${p.module}/${p.action}`, p.args);
  } catch (e) {
    // Session fermée, ou pas d'internet du tout : elle n'est pas arrivée.
    if (e.code === "bridge.unauthorized" || e.why === "nonet") changePending(p, { sent: undefined });
    if (e.code === "bridge.unauthorized" || e.code === "net.unreachable") return "stop";
    // Refusée par le PC (mode simple, carnet plein…) : on le dit, sans la forcer.
    changePending(p, null);
    return "refused";
  }
  changePending(p, null);
  return "sent";
}

async function flushPending() {
  // Avant Face ID, le PC refuserait tout : on attend le déverrouillage.
  if (flushing || !session) return;
  flushing = true;
  let sent = 0;
  const refused = [];
  const next = () => pendingList().find((p) => !pendingWhy(p));
  try {
    for (let p = next(); p && session; p = next()) {
      const end = await sendPending(p);
      if (end === "stop") break;
      if (end === "sent") sent += 1;
      else refused.push(t(`module.${p.module}.name`));
    }
    if (refused.length) toast(t("pending.refused", { n: sent, list: [...new Set(refused)].join(", ") }), { error: true });
    else if (sent && !next()) toast(t("pending.sent"));
  } finally {
    flushing = false;
  }
}

// ---------- la barre et la liste ----------
function showPending() {
  // Les notes rapides comptent une fois déverrouillé (avant, l'écran le dit déjà).
  const n = pendingList().length + (session ? quickNotes().length : 0);
  $("pending-bar").hidden = n === 0;
  $("pending-see").hidden = !session;
  if (n) $("pending-text").textContent = t(n === 1 ? "pending.one" : "pending.many", { n });
  if (!$("pending-sheet").open) return;
  if (n && session) renderPending();
  else closePending();
}

function closePending() {
  if ($("pending-sheet").open) $("pending-sheet").close();
  $("pending-list").replaceChildren();
}

function pendingRow({ name, text, at, state, send, drop }) {
  const when = new Date(at).toLocaleString(document.documentElement.lang, { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const button = (key, cls, run) => {
    const b = el("button", { type: "button", className: `pill small ghost ${cls}`, textContent: t(key) });
    b.setAttribute("aria-label", `${t(key)} : ${text || name}`);
    b.addEventListener("click", run);
    return b;
  };
  return el(
    "li",
    {},
    el("strong", { textContent: name }),
    ...(text ? [el("span", { className: "pending-what", textContent: text })] : []),
    el("span", { className: "detail", textContent: `${when} · ${t(state)}` }),
    el("div", { className: "chips" }, ...(send ? [button("pending.send", "pending-send", send)] : []), button("pending.drop", "pending-drop", drop)),
  );
}

function renderPending() {
  const own = pendingList().map((p) => {
    const why = pendingWhy(p);
    return pendingRow({
      name: p.module === "power" ? t("action.lock") : t(`module.${p.module}.name`),
      text: p.action === "toggle" ? t("notes.check") : String(p.args?.text ?? ""),
      at: p.at,
      state: `pending.state.${why || "auto"}`,
      // L'appui la rend neuve : elle part maintenant, ou dès que le PC répond.
      send: why && (() => (changePending(p, { at: Date.now(), sent: undefined }), flushPending())),
      drop: () => changePending(p, null),
    });
  });
  const quick = quickNotes().map((n) =>
    pendingRow({
      name: t("quicknote.title"),
      text: n.text,
      at: n.at,
      state: "pending.state.quick",
      send: () => flushQuickNotes(),
      drop: () => {
        saveQuickNotes(quickNotes().filter((x) => x.at !== n.at || x.text !== n.text));
        showPending();
      },
    }),
  );
  $("pending-list").replaceChildren(...own, ...quick);
}

// ---------- note rapide, PC injoignable ----------
let quickNoteOnce = false;
/** L'option est éteinte mais le PC ne répond pas : on propose d'écrire quand
 *  même. Le formulaire ne s'ouvre que sur un appui, pour cette fois. */
function offerQuickNote(down) {
  $("qn-offer").hidden = !(down && me?.credentialId && $("qn-form").hidden);
}
/** Cette note est-elle déjà dans le carnet du PC ? */
async function noteArrived(text) {
  const flat = (s) => String(s).replace(/\s+/g, " ").trim();
  const { notes = [] } = await api("POST", "/api/call/notes/list", {});
  return notes.some((n) => flat(n.text) === flat(text));
}

document.addEventListener("DOMContentLoaded", () => {
  $("pending-see").addEventListener("click", () => {
    if (!session) return;
    renderPending();
    $("pending-sheet").showModal();
  });
  $("pending-close").addEventListener("click", closePending);
  $("pending-sheet").addEventListener("click", (e) => e.target === $("pending-sheet") && closePending());
  $("qn-offer").addEventListener("click", () => {
    quickNoteOnce = true;
    showQuickNoteForm();
    $("qn-offer").hidden = true;
    $("qn-text").focus();
  });
});
