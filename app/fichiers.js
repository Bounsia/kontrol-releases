"use strict";
// Kontrol by Bounsia — le téléphone : envoyer, recevoir, chercher un fichier, copier les réglages.
// Chargé après app.js, dont il reprend les outils.

// ---------- fichiers vers le PC ----------
// Le fichier part en morceaux, l'un après l'autre, dans le tunnel chiffré.
function sliceBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function sendChunk(args) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await callModule("files", "upload_chunk", args);
    } catch (e) {
      // Coupure réseau passagère : on renvoie le même morceau.
      if (e.code !== "net.unreachable" || attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

function fileRow(file) {
  const li = document.createElement("li");
  const head = document.createElement("div");
  head.className = "file-name";
  const name = document.createElement("span");
  name.textContent = file.name;
  const state = document.createElement("span");
  head.append(name, state);
  const bar = document.createElement("div");
  bar.className = "bar";
  const fill = document.createElement("div");
  bar.append(fill);
  // Une croix par fichier : arrête celui-là, pas les autres.
  const cross = document.createElement("button");
  cross.type = "button";
  cross.className = "file-stop";
  cross.textContent = "✕";
  cross.setAttribute("aria-label", t("files.stop_one", { name: file.name }));
  head.append(cross);
  const again = document.createElement("button");
  again.type = "button";
  again.className = "pill ghost small";
  again.textContent = t("files.resume");
  again.hidden = true;
  li.append(head, bar, again);
  $("files-progress").prepend(li);
  state.textContent = t("files.waiting");
  return {
    stop: false,
    cancel(run) {
      cross.hidden = false;
      cross.onclick = run;
    },
    resume(run) {
      again.hidden = !run;
      again.onclick = run;
    },
    progress(done) {
      li.classList.remove("failed", "sent");
      const pct = file.size ? Math.round((done / file.size) * 100) : 100;
      fill.style.width = `${pct}%`;
      state.textContent = `${pct} %`;
    },
    end(text, failed = false) {
      li.classList.toggle("failed", failed);
      li.classList.toggle("sent", !failed);
      cross.hidden = true;
      state.textContent = failed ? text : `✓ ${text}`;
      $("files-clear").hidden = false;
    },
  };
}

async function sendFile(file, row = fileRow(file), started = null) {
  let id = started?.id ?? null;
  row.resume(null);
  try {
    const start = started ?? (await callModule("files", "upload_start", { name: file.name, size: file.size }));
    id = start.id;
    row.cancel(() => row.stop = true);
    // Envoi repris : le PC dit jusqu'où il a tout reçu.
    let offset = started ? (await callModule("files", "upload_status", { id })).written : 0;
    row.progress(offset);
    for (; offset < file.size; offset += start.chunk) {
      if (row.stop) {
        await callModule("files", "upload_cancel", { id }).catch(() => {});
        return row.end(t("files.cancelled"), true);
      }
      const data = await sliceBase64(file.slice(offset, offset + start.chunk));
      await sendChunk({ id, offset, data });
      lastTouch = Date.now(); // un long envoi ne verrouille pas l'appli en route
      row.progress(Math.min(offset + start.chunk, file.size));
    }
    const { name } = await callModule("files", "upload_finish", { id });
    row.progress(file.size);
    row.end(t("files.sent", { name }));
  } catch (e) {
    // Coupure : le PC garde ce qu'il a reçu 10 minutes, « Reprendre » continue.
    if (id && e.code === "net.unreachable") {
      row.end(t("files.interrupted"), true);
      row.resume(() => sendFile(file, row, { id, chunk: 1024 * 1024 }));
    } else {
      if (id) callModule("files", "upload_cancel", { id }).catch(() => {});
      row.end(t("files.failed"), true);
    }
    handleError(e);
  }
}

async function sendFiles(list) {
  const btn = $("files-pick");
  btn.disabled = true;
  // Safari coupe l'envoi si l'appli passe derrière ou si l'écran s'éteint.
  $("files-stay").hidden = false;
  await keepScreenOn();
  try {
    const rows = list.map((file) => {
      const row = fileRow(file);
      row.cancel(() => {
        row.stop = true;
        row.end(t("files.cancelled"), true);
      });
      return [file, row];
    });
    for (const [file, row] of rows) if (!row.stop) await sendFile(file, row);
  } finally {
    btn.disabled = false;
    $("files-stay").hidden = true;
    if (!document.body.classList.contains("live-open")) dropScreenLock();
    $("files-input").value = "";
  }
}

// ---------- recevoir un fichier du PC ----------
// Le fichier reste en mémoire seulement, jusqu'à ce que tu l'enregistres
// (ou que l'appli se verrouille) : aucune copie dans l'appli.
let currentOffer = null;
let receiving = false;
let received = null;

function sizeText(bytes) {
  const lang = document.documentElement.lang;
  const units = lang === "fr" ? ["o", "Ko", "Mo", "Go"] : ["B", "KB", "MB", "GB"];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return `${bytes.toLocaleString(lang, { maximumFractionDigits: i ? 1 : 0 })} ${units[i]}`;
}

const MIME = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", heic: "image/heic",
  mp4: "video/mp4", mov: "video/quicktime", mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav",
  pdf: "application/pdf", txt: "text/plain", zip: "application/zip",
};
function mimeOf(name) {
  return MIME[name.split(".").pop().toLowerCase()] ?? "application/octet-stream";
}

let receivedId = "";
function clearOffer() {
  receivedId = "";
  currentOffer = null;
  received = null;
  $("files-offer").hidden = true;
}

// ---------- recherche de fichiers du PC ----------
// Le PC ne renvoie que des noms et des numéros provisoires : jamais de chemin.
const KIND_ICON = { image: "image", video: "video", audio: "music", doc: "file", archive: "archive", program: "tools", other: "file" };

let searchAsked = 0;
async function refreshSearch() {
  // Le réglage change rarement : demandé à l'ouverture, puis chaque minute.
  if (Date.now() - searchAsked < 60_000) return;
  let on = false;
  try {
    const r = await callModule("files", "search_status");
    on = r.enabled === true;
    searchAsked = Date.now();
    // Le vrai dossier de réception, s'il a été changé sur le PC.
    if (r.folder) $("files-where").textContent = t("files.hint_folder", { folder: r.folder });
  } catch {
    // PC plus ancien (sans recherche) : rien à montrer.
    $("search-box").hidden = true;
    $("search-off").hidden = true;
    return;
  }
  $("search-box").hidden = !on;
  $("search-off").hidden = on;
}

function searchDate(secs) {
  return secs ? new Date(secs * 1000).toLocaleDateString(document.documentElement.lang, { day: "numeric", month: "short", year: "numeric" }) : "";
}

/** Photos, Vidéos, Documents, Tout : seulement les genres trouvés. */
function searchKinds(results) {
  const box = $("search-kinds");
  const kinds = ["image", "video", "doc"].filter((k) => results.some((f) => f.kind === k));
  const show = (kind) => {
    for (const li of $("search-results").children) li.hidden = kind !== "all" && li.dataset.kind !== kind;
    for (const b of box.children) b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
  };
  box.replaceChildren(
    ...(kinds.length > 1 || (kinds.length && results.some((f) => f.kind !== kinds[0])) ? ["all", ...kinds] : []).map((kind) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip-btn";
      b.dataset.kind = kind;
      b.textContent = t(`search.kind.${kind}`);
      b.addEventListener("click", () => show(kind));
      return b;
    }),
  );
  show("all");
}

async function runSearch() {
  const query = $("search-input").value.trim();
  const msg = $("search-msg");
  const list = $("search-results");
  if (query.length < 2) {
    msg.textContent = t("error.files.search_query");
    return;
  }
  msg.textContent = t("search.searching");
  list.replaceChildren();
  try {
    const r = await callModule("files", "search", { query });
    const results = r.results ?? [];
    list.replaceChildren(...results.map(searchItem));
    results.forEach((f, i) => (list.children[i].dataset.kind = f.kind));
    searchKinds(results);
    if (!results.length) msg.textContent = t("search.none", { query });
    else if (r.total > results.length) msg.textContent = t("search.more", { shown: results.length, total: r.total });
    else msg.textContent = r.missed?.length ? t("search.missed", { list: r.missed.join(", ") }) : r.cut ? t("search.cut") : "";
  } catch (e) {
    msg.textContent = humanError(e);
    if (e.code === "files.search_off") {
      searchAsked = 0;
      refreshSearch();
    }
  }
}

function searchItem(f) {
  const li = document.createElement("li");
  li.className = "search-hit";
  const icon = document.createElement("span");
  icon.className = "search-icon";
  icon.append(Commun.icon(KIND_ICON[f.kind] ?? KIND_ICON.other));
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("div");
  text.className = "search-text";
  const name = document.createElement("p");
  name.className = "search-name";
  name.textContent = f.name;
  const where = document.createElement("p");
  where.className = "search-where";
  where.textContent = [f.place, sizeText(f.size), searchDate(f.modified)].filter(Boolean).join(" · ");
  text.append(name, where);
  const actions = document.createElement("div");
  actions.className = "search-actions";
  if (f.open) {
    const open = document.createElement("button");
    open.type = "button";
    open.className = "pill ghost small";
    open.textContent = t("search.open");
    open.addEventListener("click", () =>
      press(open, async () => {
        await callModule("files", "search_open", { id: f.id });
        toast(t("search.opened", { name: f.name }));
      }),
    );
    actions.append(open);
  }
  const get = document.createElement("button");
  get.type = "button";
  get.className = "pill small";
  get.textContent = t("search.get");
  get.addEventListener("click", () =>
    press(get, async () => {
      // Face ID est demandé par le PC avant l'envoi.
      await callModule("files", "search_send", { id: f.id, name: f.name });
      await refreshOffer();
      $("files-offer").scrollIntoView({ behavior: "smooth", block: "center" });
      await receiveOffer();
    }),
  );
  actions.append(get);
  li.append(icon, text, actions);
  return li;
}

async function refreshOffer() {
  if (receiving || received) return;
  const { offer, waiting = [] } = await callModule("files", "outbox");
  $("files-offer-more").hidden = !waiting.length;
  if (waiting.length) $("files-offer-more").textContent = t("files.offer_more", { n: waiting.length });
  if (!offer) {
    if (currentOffer) clearOffer();
    return;
  }
  if (offer.id === currentOffer?.id) return;
  currentOffer = offer;
  $("files-offer-name").textContent = `${offer.name} · ${sizeText(offer.size)}`;
  $("files-offer-actions").hidden = false;
  $("files-offer-bar").hidden = true;
  $("files-offer-save").hidden = true;
  $("files-offer").hidden = false;
  toast(t("files.offer_toast", { name: offer.name }));
}

function bytesOf(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function fetchChunk(id, offset) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await callModule("files", "download_chunk", { id, offset });
    } catch (e) {
      // Coupure réseau passagère : on redemande le même morceau.
      if (e.code !== "net.unreachable" || attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function receiveOffer() {
  const offer = currentOffer;
  if (!offer) return;
  receiving = true;
  $("files-offer-actions").hidden = true;
  $("files-offer-bar").hidden = false;
  const fill = $("files-offer-fill");
  fill.style.width = "0%";
  const parts = [];
  try {
    for (let offset = 0; ; ) {
      const r = await fetchChunk(offer.id, offset);
      if (currentOffer !== offer) return; // appli verrouillée en route
      parts.push(bytesOf(r.data));
      offset = r.next;
      lastTouch = Date.now(); // une longue réception ne verrouille pas l'appli
      const pct = offer.size ? Math.round((offset / offer.size) * 100) : 100;
      fill.style.width = `${pct}%`;
      $("files-offer-name").textContent = `${offer.name} · ${pct} % (${sizeText(offset)} / ${sizeText(offer.size)})`;
      if (r.done) break;
    }
    received = new File(parts, offer.name, { type: mimeOf(offer.name) });
    receivedId = offer.id;
    const save = $("files-offer-save");
    save.textContent = t("files.offer_save", { name: offer.name });
    save.hidden = false;
    $("files-offer-bar").hidden = true;
  } catch (e) {
    clearOffer();
    handleError(e);
  } finally {
    receiving = false;
  }
}

/** Ouvre le menu de partage (Enregistrer dans Fichiers, Photos…). Il
 *  demande un appui juste avant : c'est pour ça que ce bouton est à part. */
async function saveReceived() {
  const file = received;
  if (!file) return;
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e.name === "AbortError") return; // menu fermé : le bouton reste
      throw e;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  toast(t("files.offer_saved"));
  // Le PC passe au fichier suivant seulement maintenant : enregistré pour de bon.
  if (receivedId) await callModule("files", "download_done", { id: receivedId }).catch(() => {});
  clearOffer();
}

// ---------- copie des réglages, pour un nouveau PC ----------
// Le PC la donne chiffrée avec son code de récupération : le téléphone la
// garde sans pouvoir la lire, et la dépose sur un nouveau PC qui affiche un
// QR code. Module éteint sur le PC = copie effacée du téléphone.
const loadCopy = () => idb("readonly", (st) => st.get("settings-copy"));
const saveCopy = (copy) => idb("readwrite", (st) => st.put(copy, "settings-copy"));
const forgetCopy = () => idb("readwrite", (st) => st.delete("settings-copy"));

async function refreshSettingsCopy() {
  if (!modules.has("settings-copy")) {
    await forgetCopy().catch(() => {});
    return;
  }
  try {
    const { sealed } = await callModule("settings-copy", "get");
    await saveCopy({ sealed, at: Date.now() });
  } catch (e) {
    if (e.code !== "settings_copy.no_code") handleError(e, { quiet: true });
    else $("copy-state").textContent = t(e.messageKey ?? "error.settings_copy.no_code");
  }
  showCopyState();
}

async function showCopyState() {
  const copy = await loadCopy().catch(() => null);
  $("copy-send").disabled = !copy;
  if (copy) {
    const when = new Date(copy.at).toLocaleString(document.documentElement.lang, { dateStyle: "long", timeStyle: "short" });
    $("copy-state").textContent = t("copy.ready", { when });
  } else if (!$("copy-state").textContent) {
    $("copy-state").textContent = t("error.settings_copy.no_code");
  }
}

let scanStream = null;
let scanFrame = 0;

function stopScanner() {
  cancelAnimationFrame(scanFrame);
  scanStream?.getTracks().forEach((track) => track.stop());
  scanStream = null;
  $("scanner-video").srcObject = null;
  $("scanner").hidden = true;
}

function loadJsQR() {
  if (window.jsQR) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "vendor/jsQR.js";
    s.onload = resolve;
    s.onerror = () => reject(new KontrolError("copy.scanner_failed", "copy.scanner_failed"));
    document.head.append(s);
  });
}

/** Le QR code d'un nouveau PC : https://<pc>.ts.net/#restore=<jeton>. */
function parseRestoreQr(text) {
  try {
    const url = new URL(text);
    const token = url.hash.match(/^#restore=([0-9a-f]{32})$/)?.[1];
    if (url.protocol !== "https:" || !url.hostname.endsWith(".ts.net") || !token) return null;
    if (url.hostname === location.hostname) return { self: true };
    return { host: url.hostname, token };
  } catch {
    return null;
  }
}

async function openScanner() {
  const copy = await loadCopy().catch(() => null);
  if (!copy) return toast(t("error.settings_copy.no_code"), { error: true });
  return scanQr("copy.scan_hint", (text) => {
    const target = parseRestoreQr(text);
    if (target?.self) toast(t("copy.same_pc"), { error: true });
    else if (target) {
      sendCopy(target, copy);
      return true;
    }
    return false;
  });
}

/** Le QR code d'appairage de CE PC : https://<ce pc>/#pair=<code>. */
function parsePairQr(text) {
  try {
    const url = new URL(text);
    const code = url.hash.match(/^#pair=([A-Za-z0-9_-]{16,64})(?:&|$)/)?.[1];
    if (url.protocol !== "https:" || !code) return null;
    // L'appli est liée à l'adresse de son PC : le QR d'un autre PC ne sert à rien ici.
    if (url.hostname !== location.hostname) return { other: true };
    window.kontrolHome?.take(url.hash);
    return { code };
  } catch {
    return null;
  }
}

/** Appairage depuis l'appli elle-même (icône de l'écran d'accueil) :
 *  l'appareil photo de l'iPhone ouvrirait le QR dans Safari, pas ici. */
function scanPairing() {
  return scanQr("pairing.scan_hint", (text) => {
    const found = parsePairQr(text);
    if (found?.other) toast(t("pairing.other_pc"), { error: true });
    else if (found) {
      (async () => {
        if (!(await pair(found.code))) return;
        me = await loadIdentity();
        showLock();
      })().catch((e) => handleError(e));
      return true;
    }
    return false;
  });
}

/** Caméra + lecture de QR. `onText` renvoie vrai quand le code convient :
 *  la caméra s'arrête alors aussitôt. Rien n'est enregistré. */
async function scanQr(hintKey, onText) {
  await loadJsQR();
  $("scanner-hint").textContent = t(hintKey);
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  } catch {
    return toast(t("copy.camera_denied"), { error: true });
  }
  const video = $("scanner-video");
  video.srcObject = scanStream;
  $("scanner").hidden = false;
  await video.play().catch(() => {});
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  let seen = ""; // un même QR n'est traité (et signalé) qu'une fois
  const tick = () => {
    if (!scanStream) return;
    lastTouch = Date.now(); // scanner ne verrouille pas l'appli
    if (video.readyState >= 2 && video.videoWidth) {
      const scale = Math.min(1, 720 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = window.jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
      if (found && found.data !== seen) {
        seen = found.data;
        if (onText(found.data)) return stopScanner();
      }
    }
    scanFrame = requestAnimationFrame(tick);
  };
  scanFrame = requestAnimationFrame(tick);
}

/** Dépose la copie chiffrée sur le nouveau PC, directement par Tailscale. */
async function sendCopy({ host, token }, copy) {
  let res;
  try {
    res = await fetch(`https://${host}/api/restore/${token}`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: copy.sealed,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
  } catch {
    return toast(t("copy.unreachable"), { error: true });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data.error ?? {};
    return toast(t(e.message_key ?? "error.generic"), { error: true, code: e.code ?? `http.${res.status}` });
  }
  toast(t("copy.sent"), { duration: 8000 });
}

function applyModules() {
  $("status").hidden = !modules.has("system-status");
  document.querySelectorAll("[data-module]").forEach((el) => {
    el.hidden = !modules.has(el.dataset.module);
  });
  // Les fonctions désactivées n'apparaissent pas du tout.
  $("control").hidden = !modules.has("power") && !modules.has("panic");
  window.kontrolOnePlayer?.();
}
