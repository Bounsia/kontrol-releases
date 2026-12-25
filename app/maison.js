// « À la maison » : cette page parle au PC en direct sur le Wi-Fi, par un
// canal chiffré, sans Tailscale et sans serveur au milieu. Ne sert que si le
// QR code du PC l'a demandé ; sinon, tout passe comme avant.
//
// Le navigateur vérifie lui-même l'empreinte de la clé du PC (lue dans le QR
// code) : un imposteur sur le Wi-Fi est refusé avant le premier message.
"use strict";

(() => {
  const KEY = "kontrol.home";
  const PIECE = 16 * 1024 - 5;
  const CONNECT_MS = 6000;
  // Au-delà, on laisse le navigateur vider sa file avant d'en ajouter.
  const FULL = 1024 * 1024;

  const read = () => {
    try {
      const h = JSON.parse(localStorage.getItem(KEY) || "null");
      return h?.key && h?.secret && Array.isArray(h.at) ? h : null;
    } catch {
      return null;
    }
  };
  let home = read();
  let link = null; // { pc, channel, asked: Map }
  let opening = null;
  let before = null; // { home } : le PC d'avant, pendant un essai d'appairage

  // Seulement la maison ou Tailscale (mêmes règles que `is_local` sur le PC) :
  // un lien piégé ne peut pas envoyer ce téléphone vers Internet.
  const ADDRESS = /^((\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})):(\d{1,5})$/;
  function goodAddress(text) {
    const m = typeof text === "string" && text.match(ADDRESS);
    if (!m) return false;
    const [a, b, c, d, port] = m.slice(2).map(Number);
    if ([a, b, c, d].some((n) => n > 255) || port < 1 || port > 65535) return false;
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128);
  }
  const goodAddresses = (list) => list.filter(goodAddress).slice(0, 6);

  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(home));
    } catch {}
  }

  /** Les renseignements du PC dans le QR code : #pair=…&key=…&secret=…&at=…
   *  Rien n'est gardé avant que l'appairage soit accepté (`keep`). */
  function take(hash) {
    const q = new URLSearchParams(hash.replace(/^#/, ""));
    const [key, secret, at] = [q.get("key") ?? "", q.get("secret") ?? "", goodAddresses((q.get("at") ?? "").split(","))];
    if (!/^[\w-]{43}$/.test(key) || !/^[\w-]{22}$/.test(secret) || !at.length) return false;
    before ??= { home };
    home = { key, secret, at };
    drop();
    return true;
  }

  /** Appairage accepté sur le PC : c'est lui, on le garde. */
  function keep() {
    if (!before) return;
    before = null;
    write();
  }

  /** Appairage refusé ou raté : on revient au PC d'avant. */
  function undo() {
    if (!before) return;
    home = before.home;
    before = null;
    drop();
  }

  /** La box a changé l'adresse du PC : il la donne lui-même, déjà relié. */
  function learn(at) {
    const list = Array.isArray(at) ? goodAddresses(at) : [];
    if (!home || !list.length || list.join() === home.at.join()) return;
    home = { ...home, at: list };
    if (!before) write();
  }

  const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0"));
  async function part(what) {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`kontrol-home-v1:${what}:${home.secret}`));
    return hex(hash.slice(0, 16)).join("");
  }

  /** La réponse que le PC aurait donnée : le QR code contient tout. */
  async function pcAnswer(mid) {
    const print = hex(B64.decode(home.key)).join(":").toUpperCase();
    const at = home.at.map((a, i) => {
      const [ip, port] = a.split(":");
      return `a=candidate:${i + 1} 1 udp ${2130706431 - i * 256} ${ip} ${port} typ host`;
    });
    return [
      "v=0", "o=- 1 1 IN IP4 127.0.0.1", "s=-", "t=0 0", "a=ice-lite", `a=group:BUNDLE ${mid}`,
      "m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "c=IN IP4 0.0.0.0", `a=mid:${mid}`,
      `a=ice-ufrag:${(await part("name")).slice(0, 16)}`, `a=ice-pwd:${await part("pass")}`,
      `a=fingerprint:sha-256 ${print}`, "a=setup:passive", "a=sctp-port:5000", "a=max-message-size:262144",
      ...at, "a=end-of-candidates", "",
    ].join("\r\n");
  }

  function drop(which = link) {
    if (!which) return;
    if (link === which) link = null;
    which.pc.close();
    for (const { reject } of which.asked.values()) reject(new Error("liaison coupée"));
    which.asked.clear();
  }

  async function open() {
    const pc = new RTCPeerConnection();
    const channel = pc.createDataChannel("kontrol", { negotiated: true, id: 0 });
    channel.binaryType = "arraybuffer";
    const mine = { pc, channel, asked: new Map(), next: 1 };
    channel.onmessage = ({ data }) => receive(mine, new Uint8Array(data));
    channel.onclose = () => drop(mine);
    pc.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(pc.connectionState)) drop(mine);
    };
    let timer;
    try {
      const ready = new Promise((resolve, reject) => {
        channel.onopen = resolve;
        timer = setTimeout(() => reject(new Error("le PC ne répond pas")), CONNECT_MS);
      });
      ready.catch(() => {});
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await pc.setRemoteDescription({ type: "answer", sdp: await pcAnswer(offer.sdp.match(/a=mid:(\S+)/)?.[1] ?? "0") });
      await ready;
    } catch (e) {
      pc.close();
      throw e;
    } finally {
      clearTimeout(timer);
    }
    link = mine;
    return mine;
  }

  function receive(from, data) {
    if (data.length < 5) return;
    const id = new DataView(data.buffer).getUint32(0);
    const asked = from.asked.get(id);
    if (!asked) return;
    asked.pieces.push(data.subarray(5));
    if (data[4] !== 1) return;
    from.asked.delete(id);
    new Blob(asked.pieces).text().then((text) => {
      const { status, body } = JSON.parse(text);
      asked.resolve({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(body) });
    }).catch(asked.reject);
  }

  async function send(to, id, text) {
    const bytes = new TextEncoder().encode(text);
    for (let at = 0; at === 0 || at < bytes.length; at += PIECE) {
      while (to.channel.bufferedAmount > FULL) await new Promise((r) => setTimeout(r, 10));
      const piece = bytes.subarray(at, at + PIECE);
      const m = new Uint8Array(5 + piece.length);
      new DataView(m.buffer).setUint32(0, id);
      m[4] = at + PIECE >= bytes.length ? 1 : 0;
      m.set(piece, 5);
      to.channel.send(m);
    }
  }

  /** Comme `fetch`, vers le PC : par le canal direct si cette page en a un. */
  async function pcFetch(path, options = {}) {
    if (!home) return fetch(path, options);
    const { method = "GET", headers = {}, body, signal } = options;
    const stopped = () => new DOMException("arrêté", "AbortError");
    if (signal?.aborted) throw stopped();
    const work = (async () => {
      if (!link) {
        opening ??= open().finally(() => (opening = null));
        await opening;
      }
      const to = link;
      if (!to) throw new Error("liaison coupée");
      const id = to.next++;
      const answer = new Promise((resolve, reject) => to.asked.set(id, { resolve, reject, pieces: [] }));
      answer.catch(() => {});
      signal?.addEventListener("abort", () => {
        to.asked.delete(id);
        // Plus aucune réponse : l'iPhone a changé de réseau, ou le PC dort.
        // La prochaine demande ouvrira une liaison neuve.
        if (to.pc.connectionState !== "connected" || to.asked.size > 3) drop(to);
      });
      const session = headers.Authorization?.replace(/^Bearer /, "");
      await send(to, id, JSON.stringify({ method, path, session, body }));
      return answer;
    })();
    if (!signal) return work;
    return Promise.race([work, new Promise((_, reject) => signal.addEventListener("abort", () => reject(stopped())))]);
  }

  /** Par où passe la liaison en ce moment : « home », « tailscale », ou « »
   *  quand le navigateur ne le dit pas. */
  async function via() {
    if (!link) return "";
    const stats = [...(await link.pc.getStats()).values()];
    const chosen = stats.find((s) => s.type === "transport" && s.selectedCandidatePairId)?.selectedCandidatePairId;
    const pair = stats.find((s) => s.type === "candidate-pair" && (chosen ? s.id === chosen : s.nominated && s.state === "succeeded"));
    const far = stats.find((s) => s.id === pair?.remoteCandidateId);
    const ip = far?.address ?? far?.ip ?? "";
    if (!goodAddress(`${ip}:1`)) return "";
    return ip.startsWith("100.") ? "tailscale" : "home";
  }

  window.kontrolHome = { via, take, keep, undo, learn, pcFetch, on: () => Boolean(home) };
})();
