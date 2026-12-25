// Kontrol by Bounsia — appli téléphone.
"use strict";

const STATUS_EVERY_MS = 3000;
// Mode économie (Réglages) : état du PC toutes les 15 s, sans animations
// ni vibrations. Le reste marche pareil.
const ECO_KEY = "kontrol.eco";
const ECO_STATUS_EVERY_MS = 15_000;
const isEco = () => {
  try {
    return localStorage.getItem(ECO_KEY) === "1";
  } catch {
    return false;
  }
};
document.documentElement.classList.toggle("eco", isEco());
// Version de cette page : doit être celle de l'appli du PC (un test le vérifie).
const PAGE_VERSION = "1.1.1";
// Une seule recharge par version annoncée, jamais de boucle.
const RELOADED_FOR_KEY = "kontrol.reloaded_for";

const $ = (id) => document.getElementById(id);
let strings = {};
// Tenue quand les textes sont chargés : rien ne doit s'écrire avant.
let stringsLoaded;
const stringsReady = new Promise((done) => (stringsLoaded = done));
let modules = new Set();
let statusTimer = null;

// ---------- identité du téléphone ----------
// Le téléphone crée sa propre clé secrète ECDSA P-256, marquée « non
// exportable » : même le code de la page ne peut pas la lire, il peut
// seulement s'en servir pour signer. Elle est gardée dans IndexedDB.
const DB_NAME = "kontrol";
const B64 = {
  encode(bytes) {
    let bin = "";
    for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(text) {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4);
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  },
};

function idb(mode, work) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("identity");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("identity", mode);
      const req = work(tx.objectStore("identity"));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    };
  });
}
const loadIdentity = () => idb("readonly", (st) => st.get("me"));
const saveIdentity = (me) => idb("readwrite", (st) => st.put(me, "me"));
const forgetIdentity = () => idb("readwrite", (st) => st.delete("me"));

// Le QR code « Récupérer depuis mon téléphone » d'un nouveau PC, scanné
// avec l'appareil photo au lieu de l'appli : on explique quoi faire.
function takeRestoreFromUrl() {
  const wrong = location.hash.startsWith("#restore=");
  if (wrong) history.replaceState(null, "", location.pathname);
  return wrong;
}

// Le QR code ouvre https://pc.ts.net/#pair=<code>. Le « # » n'est jamais
// envoyé dans l'adresse : on lit le code puis on l'efface tout de suite.

function takePairCodeFromUrl() {
  const match = location.hash.match(/^#pair=([A-Za-z0-9_-]{16,64})(?:&|$)/);
  // QR code « À la maison » : la clé et l'adresse du PC sont dedans.
  const home = Boolean(match && window.kontrolHome?.take(location.hash));
  history.replaceState(null, "", location.pathname);
  return match ? { code: match[1], home } : null;
}

function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  return t("pairing.phone");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Appairage : clé créée ici, code à 6 chiffres confirmé sur le PC. */
async function pair(code) {
  let ok = false;
  try {
    ok = await pairNow(code);
    return ok;
  } finally {
    // Refusé ou raté : le téléphone garde le PC qu'il avait avant.
    if (ok) window.kontrolHome?.keep();
    else window.kontrolHome?.undo();
  }
}

async function pairNow(code) {
  showPairing();
  $("pair-scan").hidden = true;
  $("pair-icon-hint").hidden = true;
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const publicKey = B64.encode(await crypto.subtle.exportKey("raw", keys.publicKey));
  const { request_id, verification } = await api("POST", "/api/pair/start", {
    code,
    public_key: publicKey,
    name: deviceName(),
  }, { anonymous: true });
  $("pair-text").textContent = t("pairing.compare");
  $("pair-code").textContent = verification;
  $("pair-code").hidden = false;
  $("pair-wait").hidden = false;
  // On attend le clic sur le PC (au plus 5 minutes).
  for (let i = 0; i < 200; i++) {
    await sleep(1500);
    const r = await api("GET", `/api/pair/status/${encodeURIComponent(request_id)}`, undefined, { anonymous: true });
    if (r.status === "approved") {
      await saveIdentity({ deviceId: r.device_id, privateKey: keys.privateKey });
      // Sans ça, le navigateur peut effacer la clé (et il faudrait tout relier).
      navigator.storage?.persist?.().catch(() => {});
      $("pair-code").hidden = true;
      $("pair-wait").hidden = true;
      return true;
    }
    if (r.status !== "pending") break;
  }
  $("pair-code").hidden = true;
  $("pair-wait").hidden = true;
  $("pair-text").textContent = t("pairing.refused");
  $("pair-scan").hidden = false;
  return false;
}

// ---------- connexion : clé du téléphone + Face ID ----------
// Le PC envoie un défi aléatoire. Le téléphone le signe deux fois : avec
// sa clé secrète (« c'est bien ce téléphone ») et avec sa passkey Face ID
// (« c'est bien son propriétaire »). La session est gardée en mémoire
// seulement : fermer ou recharger la page reverrouille.
let session = null;
let me = null; // identité du téléphone (IndexedDB)
let prepared = null; // défi déjà signé, prêt pour le prochain appui
let preparedAt = 0;
let prepareTimer = null;
// Réglable sur le PC (5, 15 ou 30 min) ; le PC ferme la session au même moment.
let AUTO_LOCK_MS = 5 * 60 * 1000;
let lastTouch = Date.now();

const getChallenge = async () => (await api("POST", "/api/auth/challenge", undefined, { anonymous: true })).nonce;

async function deviceSignature(nonce) {
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    me.privateKey,
    new TextEncoder().encode(`kontrol-login-v1:${nonce}`),
  );
  return B64.encode(sig);
}

/** Face ID : l'iPhone signe le défi avec la passkey, après le visage. */
async function faceIdProof(nonce) {
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: B64.decode(nonce),
      rpId: location.hostname,
      allowCredentials: [{ type: "public-key", id: B64.decode(me.credentialId) }],
      userVerification: "required",
      timeout: 60000,
    },
  });
  const r = cred.response;
  return {
    credential_id: B64.encode(cred.rawId),
    authenticator_data: B64.encode(r.authenticatorData),
    client_data_json: B64.encode(r.clientDataJSON),
    signature: B64.encode(r.signature),
  };
}

/** Crée la passkey Face ID, liée à l'adresse Tailscale du PC. */
async function createPasskey() {
  const cred = await navigator.credentials.create({
    publicKey: {
      rp: { id: location.hostname, name: "Kontrol" },
      user: {
        id: crypto.getRandomValues(new Uint8Array(16)),
        name: `Kontrol · ${location.hostname.split(".")[0]}`,
        displayName: "Kontrol",
      },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
      attestation: "none",
      timeout: 60000,
    },
  });
  const spki = cred.response.getPublicKey?.();
  if (!spki) throw new KontrolError("faceid.unsupported", "error.faceid.unsupported");
  const key = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
  return { credentialId: B64.encode(cred.rawId), publicKey: B64.encode(await crypto.subtle.exportKey("raw", key)) };
}

/** Prépare le défi AVANT l'appui : sur iPhone, Face ID doit s'ouvrir
 *  tout de suite après le geste, sans attendre le réseau. */
async function prepare() {
  $("unlock").disabled = true;
  try {
    const nonce = await getChallenge();
    const signature = await deviceSignature(nonce);
    if (me.credentialId) {
      prepared = { nonce, signature };
    } else {
      // Pas encore de Face ID : la clé seule donne juste le droit de le créer.
      const r = await api("POST", "/api/auth/login", { device_id: me.deviceId, nonce, signature }, { anonymous: true });
      prepared = { setupSession: r.session };
    }
    preparedAt = Date.now();
    $("lock-pc").textContent = t("lock.pc_ok");
    $("lock-help").hidden = true;
    offerQuickNote(false);
  } catch (e) {
    prepared = null;
    if (e.code === "net.unreachable") {
      $("lock-pc").textContent = t(downWhy ? `link.down_${downWhy}` : "lock.pc_off");
      $("lock-help").hidden = false;
      offerQuickNote(true);
    }
    handleError(e);
  } finally {
    // Raté : le bouton reste utilisable, l'appui redemande une vérification.
    $("unlock").disabled = false;
  }
}

function hideApp() {
  document.body.classList.remove("chat-full");
  window.closeLive();
  window.kontrolNotesLock?.();
  window.kontrolSante?.forget();
  closePending();
  showPending();
  stopStatusLoop();
  for (const id of ["status", "control", "launchers", "shortcuts", "mixer", "screen", "files", "media", "clipboard", "settings-copy", "league", "alerts", "panic-banner", "autoshutdown-banner"]) $(id).hidden = true;
  $("later-banner").hidden = true;
  window.kontrolToday?.();
  $("x-tips").hidden = true;
  hidePowerCountdown();
  // Les alertes reçues non plus.
  clearAlerts();
  // Le texte échangé ne reste pas à l'écran quand l'appli se verrouille.
  $("clip-text").value = "";
  // La capture de l'écran non plus, ni la liste des fichiers envoyés.
  clearScreen();
  $("files-progress").replaceChildren();
  stopScanner();
  window.kontrolScanForget?.();
  window.kontrolAsk?.close();
  clearExtras();
  // Un fichier reçu et pas encore enregistré est oublié ici, mais le PC le
  // propose encore : on peut le redemander après Face ID.
  window.kontrolAll?.forget();
  clearOffer();
  refreshClipOpen();
}

function showLock(messageKey) {
  session = null;
  hideApp();
  $("pair-needed").hidden = true;
  $("locked").hidden = false;
  const setup = !me.credentialId;
  $("lock-title").textContent = t(setup ? "lock.setup.title" : "lock.phone_locked");
  $("lock-text").textContent = t(messageKey ?? (setup ? "lock.setup.body" : "lock.body"), { n: Math.round(AUTO_LOCK_MS / 60_000) });
  $("unlock").textContent = t(setup ? "lock.setup.button" : "lock.button");
  $("guide-lock").hidden = !setup;
  if (!window.PublicKeyCredential) {
    $("lock-text").textContent = t("error.faceid.unsupported");
    $("unlock").disabled = true;
    return;
  }
  showQuickNoteForm();
  prepare();
  clearInterval(prepareTimer);
  prepareTimer = setInterval(prepare, 45_000); // le défi expire après 60 s
  if (!setup) askFaceIdAtOpen();
}

// ---------- Note rapide (écran verrouillé) ----------
// Écrire une note sans Face ID : elle reste sur ce téléphone et ne part au PC
// qu'au prochain déverrouillage, comme si tu l'écrivais à ce moment-là. Rien
// ne se lit sans Face ID : l'écran verrouillé montre seulement combien de
// notes attendent. Éteint par défaut : Réglages du téléphone.
const QN_ON_KEY = "kontrol.quicknote.on";
const QN_KEY = "kontrol.quicknote.inbox";
const QN_MAX = 10;
const QN_TEXT = 1000;
/** Ces notes sont en clair sur le téléphone : jamais plus de 7 jours. */
const QN_KEEP_MS = 7 * 24 * 3600 * 1000;

function quickNotes() {
  try {
    const list = JSON.parse(localStorage.getItem(QN_KEY) || "[]");
    return Array.isArray(list) ? list.filter((n) => n && typeof n.text === "string" && n.text.trim() && Date.now() - (n.at || Date.now()) < QN_KEEP_MS).slice(0, QN_MAX) : [];
  } catch {
    return [];
  }
}
function saveQuickNotes(list) {
  try {
    if (list.length) localStorage.setItem(QN_KEY, JSON.stringify(list.slice(0, QN_MAX)));
    else localStorage.removeItem(QN_KEY);
  } catch {}
}
function showQuickNoteForm() {
  const form = $("qn-form");
  if (!form) return;
  form.hidden = !((localStorage.getItem(QN_ON_KEY) === "1" || quickNoteOnce) && me?.credentialId);
  $("qn-text").value = "";
  const n = quickNotes().length;
  $("qn-count").hidden = n === 0;
  if (n) $("qn-count").textContent = t(n === 1 ? "quicknote.waiting_one" : "quicknote.waiting_many", { n });
  $("qn-save").disabled = n >= QN_MAX;
}
function keepQuickNote(event) {
  event.preventDefault();
  const text = $("qn-text").value.trim().slice(0, QN_TEXT);
  if (!text) return;
  const list = quickNotes();
  if (list.length >= QN_MAX) return toast(t("quicknote.full"), { error: true });
  saveQuickNotes([...list, { text, at: Date.now() }]);
  showQuickNoteForm();
  toast(t("quicknote.kept"));
}
/** Après Face ID : les notes écrites verrouillé partent au PC, dans l'ordre. */
async function flushQuickNotes() {
  let list = quickNotes();
  if (!list.length) return;
  if (!modules.has("notes")) return toast(t("quicknote.module_off"), { error: true });
  let sent = 0;
  while (list.length) {
    try {
      // La réponse s'était perdue : déjà dans le carnet, elle ne part pas deux fois.
      if (list[0].sent && (await noteArrived(list[0].text))) {
        list = list.slice(1);
        saveQuickNotes(list);
        sent += 1;
        continue;
      }
      list[0].sent = true;
      saveQuickNotes(list);
      await api("POST", "/api/call/notes/add", { text: list[0].text });
      sent += 1;
    } catch (e) {
      // Une note ne s'efface que si le PC l'a reçue. Seule exception : vide,
      // elle ne sera jamais acceptée.
      if (e.code !== "notes.empty") break;
    }
    list = list.slice(1);
    saveQuickNotes(list);
  }
  if (sent) {
    toast(t(sent === 1 ? "quicknote.sent_one" : "quicknote.sent_many", { n: sent }));
  }
  showPending();
  if (list.length) toast(t("quicknote.left", { n: list.length }), { error: true });
}

/** À l'ouverture, Face ID est demandé tout seul, une fois. Un iPhone qui veut
 *  un appui avant le refuse sans bruit : le gros bouton est là pour ça. */
let askedAtOpen = false;
async function askFaceIdAtOpen() {
  if (askedAtOpen || document.visibilityState !== "visible") return;
  askedAtOpen = true;
  for (let i = 0; i < 40 && !prepared; i++) await sleep(100);
  if (prepared && !session && !$("locked").hidden && !$("unlock").disabled && $("qn-text") !== document.activeElement) await unlock();
}

async function unlock() {
  // Pas de vérification prête, ou trop vieille (le PC l'oublie après 60 s,
  // l'iPhone fige l'appli en arrière-plan) : on en redemande une, puis Face ID.
  if (!prepared || Date.now() - preparedAt > 55_000) await prepare();
  const p = prepared;
  prepared = null;
  if (!p) return;
  $("unlock").disabled = true;
  try {
    if (p.setupSession) {
      const pk = await createPasskey();
      session = p.setupSession;
      await api("POST", "/api/auth/passkey", { credential_id: pk.credentialId, public_key: pk.publicKey });
      session = null;
      me.credentialId = pk.credentialId;
      await saveIdentity(me);
      return showLock("lock.setup.done");
    }
    const proof = await faceIdProof(p.nonce);
    const r = await api(
      "POST",
      "/api/auth/login",
      { device_id: me.deviceId, nonce: p.nonce, signature: p.signature, passkey: proof },
      { anonymous: true },
    );
    session = r.session;
    clearInterval(prepareTimer);
    $("locked").hidden = true;
    lastTouch = Date.now();
    await enter();
  } catch (e) {
    session = null;
    // Face ID annulé ou raté : on reste verrouillé, prêt à réessayer.
    if (e.name !== "NotAllowedError") handleError(e);
    if (!$("locked").hidden) prepare();
  }
}

/** Verrouille tout de suite (auto après 5 min sans toucher l'écran). */
function lockNow(messageKey) {
  if (!session && !$("locked").hidden) return; // déjà verrouillé (plusieurs cartes refusées d'un coup)
  const old = session;
  session = null;
  window.kontrolBoardClose?.();
  $("away").hidden = true;
  if (old) pcFetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${old}` } }).catch(() => {});
  showLock(messageKey);
}

function checkAutoLock() {
  if (session && Date.now() - lastTouch > AUTO_LOCK_MS) lockNow("lock.auto");
}

/** Action sensible : Face ID redemandé juste avant, pour cette action-là. */
function confirmFaceId(kind, name = "") {
  const dialog = $("faceid");
  const yes = $("faceid-yes");
  // La question dit de qui ou de quoi il s'agit, quand on le sait.
  $("faceid-title").textContent =
    name && strings[`confirm.${kind}.title_named`]
      ? t(`confirm.${kind}.title_named`, { name: name.replace(/\.exe$/i, "") })
      : (strings[`confirm.${kind}.title`] ?? t("faceid.confirm.title"));
  $("faceid-body").textContent = strings[`confirm.${kind}.body`] ?? t("faceid.confirm.body");
  return new Promise((resolve) => {
    let done = false;
    let renew = null;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearInterval(renew);
      if (dialog.open) dialog.close();
      resolve(ok);
    };
    $("faceid-no").onclick = () => finish(false);
    dialog.oncancel = () => finish(false);
    yes.disabled = true;
    yes.onclick = null;
    dialog.showModal();
    // Fenêtre laissée ouverte : la vérification est renouvelée avant ses 60 s.
    let asking = false;
    renew = setInterval(() => !asking && getChallenge().then((n) => (nonce = n)).catch(() => {}), 45_000);
    let nonce = "";
    getChallenge()
      .then((first) => {
        nonce = first;
        yes.disabled = false;
        yes.onclick = async () => {
          yes.disabled = true;
          asking = true;
          try {
            const proof = await faceIdProof(nonce);
            await api("POST", "/api/auth/confirm", { nonce, passkey: proof });
            finish(true);
          } catch (e) {
            finish(false);
            if (e.name !== "NotAllowedError") handleError(e);
          }
        };
      })
      .catch((e) => {
        finish(false);
        handleError(e);
      });
  });
}

// ---------- langues ----------
function t(key, vars = {}) {
  let s = strings[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, () => v);
  return s;
}

/** Espace insécable après « et avant » : ; ! ? : le français les détache
 *  d'une espace, qui ne doit jamais devenir un retour à la ligne. */
const keepTogether = (s) => s.replace(/« /g, "«\u00a0").replace(/ (»|[:;!?](?=\s|$))/g, "\u00a0$1");

/** Les langues de Kontrol ; « auto » suit l'appareil (anglais sinon). */
const LANGS = ["fr", "en", "es", "de", "it", "pt", "nl", "pl", "ja"];
const LANG_KEY = "kontrol.lang";

function pickLang() {
  const saved = localStorage.getItem(LANG_KEY);
  if (LANGS.includes(saved)) return saved;
  const device = (navigator.language || "en").toLowerCase().slice(0, 2);
  return LANGS.includes(device) ? device : "en";
}

/** Le choix de la langue (Réglages du PC, À propos du téléphone). */
function wireLangPick() {
  const pick = document.getElementById("lang-pick");
  if (!pick) return;
  const saved = localStorage.getItem(LANG_KEY);
  pick.value = LANGS.includes(saved) ? saved : "auto";
  pick.addEventListener("change", () => {
    if (pick.value === "auto") localStorage.removeItem(LANG_KEY);
    else localStorage.setItem(LANG_KEY, pick.value);
    changeLanguage().catch(() => location.reload());
  });
}

/** Change les textes sur place : recharger redemanderait Face ID. */
async function changeLanguage() {
  await loadStrings();
  if (!session) return showLock();
  for (const id of ["tasks-list", "macros-list", "timer-list", "stream-scenes"]) $(id)?.replaceChildren();
  window.kontrolRelabel?.();
  renderLaunchers();
  renderShortcuts();
  renderMixer();
  loadExtras();
  refreshStatus();
}

async function loadStrings() {
  const lang = pickLang();
  document.documentElement.lang = lang;
  // Un texte absent de la langue choisie s'affiche en anglais.
  const base = lang === "en" ? {} : await (await fetch("locales/en.json")).json();
  strings = { ...base, ...(await (await fetch(`locales/${lang}.json`)).json()) };
  kindTexts(); // iPhone ou Android : « Face ID » ou l'empreinte
  for (const k in strings) strings[k] = keepTogether(strings[k]);
  document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll("[data-i18n-label]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nLabel)));
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
  showPending();
  if (!wired) wireLangPick();
  wired = true;
  stringsLoaded();
}
let wired = false;

// ---------- appels au PC ----------
class KontrolError extends Error {
  constructor(code, messageKey, detail = "") {
    super(code);
    this.code = code;
    this.messageKey = messageKey;
    this.detail = detail;
  }
}

/** La phrase humaine d'une erreur (aussi utilisée par les fichiers partagés
 *  avec le PC : notes.js, extras.js, megabox.js). */
function humanError(e) {
  return t(e?.messageKey ?? e?.message_key ?? "error.generic", { detail: e?.detail ?? "" });
}

// Au bout de ces délais, on arrête d'attendre un PC qui ne répond plus. Une
// lecture est courte ; une action a plus de temps (l'arrêter trop tôt ferait
// croire qu'elle a raté) ; un fichier, une capture ou Face ID, encore plus.
let API_TIMEOUT_MS = 8000;
const LONG_CALL = /^\/api\/(auth|pair)\/|^\/api\/call\/(files|screen|settings-copy)\/(?!status|outbox$|search_status)|^\/api\/call\/stream\/clip_/;
const READ_CALL = /\/(status|snapshot|list|get|now|outbox|search_status|challenge)$/;
const timeoutFor = (method, path) => {
  if (method === "GET" || READ_CALL.test(path)) return API_TIMEOUT_MS;
  return API_TIMEOUT_MS * (LONG_CALL.test(path) ? 8 : 3);
};
let netDown = false;

// Le PC est joint par l'adresse de cette page, ou en direct à la maison.
const pcFetch = (path, options) => (window.kontrolHome ? window.kontrolHome.pcFetch(path, options) : fetch(path, options));

async function api(method, path, body, { anonymous = false } = {}) {
  let res;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutFor(method, path));
  const started = performance.now();
  try {
    const headers = anonymous ? {} : { Authorization: `Bearer ${session}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    res = await pcFetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: stop.signal,
    });
  } catch {
    // Pourquoi : pas d'internet du tout, échec immédiat (le nom du PC ne se
    // trouve pas : Tailscale coupé sur ce téléphone), ou longue attente (le
    // PC ne répond pas : éteint ou en veille). Une estimation, pas une certitude.
    const waited = performance.now() - started;
    const why = window.kontrolHome?.on() ? "home" : navigator.onLine === false ? "nonet" : waited < 1500 ? "tailscale" : "pcoff";
    window.kontrolLink?.(null, why); // le point de connexion passe au rouge
    netDown = true;
    downWhy = why;
    const error = new KontrolError("net.unreachable", "status.offline");
    error.why = why;
    // Coupée en route : le PC l'a peut-être déjà faite, on ne la refait pas.
    error.timedOut = stop.signal.aborted;
    throw error;
  } finally {
    clearTimeout(timer);
  }
  netDown = false;
  window.kontrolLink?.(performance.now() - started);
  if (session && !anonymous && pendingList().length) setTimeout(flushPending, 0);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data.error ?? {};
    throw new KontrolError(e.code ?? `http.${res.status}`, e.message_key ?? "error.generic", e.detail ?? "");
  }
  return data.ok ?? data;
}

// ---------- lecture groupée ----------
// Un tour de lecture (toutes les 3 s) part en une seule demande au lieu
// d'une par carte. Un PC qui ne la connaît pas : comme avant.
let batch = null;
let noBatch = false;
function openBatch() {
  if (!noBatch) batch = [];
}
async function sendBatch() {
  const calls = batch;
  batch = null;
  if (!calls?.length) return;
  const alone = (c) => api("POST", `/api/call/${c.module}/${c.action}`, c.args).then(c.ok, c.fail);
  try {
    const { results, ask } = await api("POST", "/api/batch", { calls: calls.map(({ module, action, args }) => ({ module, action, args: args ?? null })) });
    window.kontrolAsk?.see(ask);
    calls.forEach((c, i) => {
      const r = results?.[i] ?? {};
      if (r.error) c.fail(new KontrolError(r.error.code ?? "", r.error.message_key ?? "error.generic", r.error.detail ?? ""));
      else c.ok(r.ok);
    });
  } catch (e) {
    if (e.code !== "http.404") return calls.forEach((c) => c.fail(e));
    noBatch = true;
    calls.forEach(alone);
  }
}

async function callModule(module, action, args) {
  if (batch) return new Promise((ok, fail) => batch.push({ module, action, args, ok, fail }));
  try {
    const done = await api("POST", `/api/call/${module}/${action}`, args);
    window.kontrolDid?.(module, action, args);
    return done;
  } catch (e) {
    if (e.code === "net.unreachable" && !e.timedOut) keepForLater(module, action, args);
    // Le PC exige Face ID pour cette action : on le demande puis on réessaie.
    // « Lancer le live » et « Couper le live » ont chacun leur question.
    if (e.code !== "auth.confirm_required") throw e;
    const who = args?.name ?? args?.app ?? args?.user ?? args?.login;
    if (!(await confirmFaceId(args?.want ? `${action}.${args.want}` : action, typeof who === "string" ? who : ""))) throw new KontrolError("faceid.cancelled", "faceid.cancelled");
    const done = await api("POST", `/api/call/${module}/${action}`, args);
    window.kontrolDid?.(module, action, args);
    return done;
  }
}

// ---------- retours visuels ----------
function haptic() {
  // Android vibre ; l'iPhone n'autorise pas la vibration depuis le web,
  // le retour visuel immédiat du bouton prend le relais.
  if (!isEco()) navigator.vibrate?.(25);
}

let toastTimer = null;
let toastPrevTimer = null;
const QUIET_KEY = "kontrol.quiet";
/** Dernière disposition connue (modules allumés, mode simple) : l'appli
 *  s'affiche tout de suite à l'ouverture, puis se met à jour avec le PC. */
const LAST_KEY = "kontrol.last";

function toast(message, { error = false, code = "", action = null, duration, fix = "", report = null } = {}) {
  window.KontrolSounds?.play(error ? "error" : "ok");
  // Le message d'avant reste lisible au-dessus : deux au plus.
  const before = $("toast").hidden ? "" : $("toast-text").textContent;
  if (before && before !== message) {
    $("toast-prev").textContent = before;
    $("toast-prev").hidden = false;
    clearTimeout(toastPrevTimer);
    toastPrevTimer = setTimeout(() => ($("toast-prev").hidden = true), 4000);
  }
  // Messages de confirmation coupés : les erreurs et les « Annuler » restent.
  if (!error && !action && localStorage.getItem(QUIET_KEY) === "1") return;
  $("toast-text").textContent = message;
  // Le code sert à l'aide : rangé derrière « Détails ».
  $("toast-details").hidden = !code;
  $("toast-details").open = false;
  $("toast-code").textContent = code ? t("error.code", { code }) : "";
  $("toast").classList.toggle("error", error);
  const btn = $("toast-action");
  btn.hidden = !action;
  btn.onclick = null;
  if (action) {
    btn.textContent = action.label;
    btn.onclick = () => {
      $("toast").hidden = true;
      action.run();
    };
  }
  // Une erreur : la bonne fiche du Codex, et de quoi la signaler.
  for (const [id, run] of [["toast-fix", fix && (() => openCodex(fix))], ["toast-report", report]]) {
    $(id).hidden = !run;
    $(id).onclick = run
      ? () => {
          $("toast").hidden = true;
          run();
        }
      : null;
  }
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  if (fix || report) duration ??= 12000; // le temps de choisir
  // Un texte long reste plus longtemps (environ 15 caractères par seconde).
  toastTimer = setTimeout(() => ($("toast").hidden = true), duration ?? Math.max(error ? 6000 : 3000, 1500 + String(message).length * 65));
}

/** Un signalement prérempli s'ouvre sur GitHub : rien ne part tout seul, et le
 *  détail (qui peut contenir un nom de fichier) n'y est pas. */
function reportError(code, key) {
  const phone = /Android/i.test(navigator.userAgent) ? "Android" : /iPhone|iPad/i.test(navigator.userAgent) ? "iPhone / iPad" : "autre";
  const body = `### ${t("report.what")}\n\n\n### ${t("report.steps")}\n1. \n\n### ${t("report.tech")}\n\`\`\`\n${code}\n${key}\n${phone}\n\`\`\`\n`;
  const query = new URLSearchParams({ labels: "bug", title: `${t("report.bug_title")}${code}`, body });
  window.open(`https://github.com/Bounsia/kontrol-releases/issues/new?${query}`, "_blank", "noopener");
}

/** « Réessayer » : `again` refait la même chose, seulement si on appuie. */
function handleError(e, { quiet = false, again = null } = {}) {
  const code = String(e?.code ?? "");
  if (code === "net.unreachable") return showOffline(true);
  if (e.code === "faceid.cancelled") return;
  if (e.code === "auth.unknown_device") {
    // Téléphone retiré sur le PC : on oublie sa clé, il faudra le relier.
    forgetIdentity();
    me = null;
    showPairing();
    $("pair-text").textContent = t(e.messageKey);
    return;
  }
  // Session fermée (5 min sans rien, ou PC redémarré) : on reverrouille.
  if (e.code === "bridge.unauthorized") return me ? lockNow("lock.expired") : showPairing();
  if (code.startsWith("pair.")) {
    showPairing();
    $("pair-text").textContent = t(e.messageKey);
    return;
  }
  // Une erreur du navigateur n'a pas de code à nous (ou un numéro) : phrase générale.
  if (quiet) return;
  if (code === "net.queued") return toast(humanError(e));
  // Deux coups : ça n'a pas marché (Android ; l'iPhone ne vibre pas depuis le web).
  if (!isEco()) navigator.vibrate?.([60, 50, 60]);
  const key = String(e?.messageKey ?? "");
  toast(humanError(e), {
    error: true,
    code: key ? code : "",
    action: again && { label: t("action.retry"), run: again },
    fix: key && codexEntry(key) ? key : "",
    report: key ? () => reportError(code, key) : null,
  });
}

/** Appui sur un bouton : retour immédiat, appel, puis message. */
async function press(button, work) {
  const slow = setTimeout(() => button.classList.add("busy"), 500);
  button.classList.add("pressed");
  button.disabled = true;
  haptic();
  let ok = true;
  try {
    await work();
  } catch (e) {
    ok = false;
    handleError(e, { again: () => press(button, work) });
  } finally {
    clearTimeout(slow);
    button.disabled = false;
    button.classList.remove("pressed", "busy");
    // L'iPhone ne vibre pas depuis le web : le bouton répond à l'œil.
    button.classList.remove("press-ok", "press-fail");
    void button.offsetWidth;
    button.classList.add(ok ? "press-ok" : "press-fail");
    setTimeout(() => button.classList.remove("press-ok", "press-fail"), 700);
  }
}

function confirmSheet(kind, vars = {}) {
  $("confirm-title").textContent = t(`confirm.${kind}.title`, vars);
  $("confirm-body").textContent = t(`confirm.${kind}.body`, vars);
  $("confirm-yes").textContent = t(`confirm.${kind}.yes`, vars);
  const dialog = $("confirm");
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true });
    dialog.returnValue = "";
    dialog.showModal();
  });
}
