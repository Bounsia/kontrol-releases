"use strict";
// Kontrol by Bounsia — le « Tableau » : de gros boutons en plein écran, sur
// trois pages (Live, Jeu, Musique), pour poser le téléphone à côté du clavier.
// Ce sont les tuiles de l'accueil : mêmes boutons, même Face ID, mêmes règles.
// L'écran reste allumé ; le verrouillage automatique, lui, ne change pas.
(() => {
  const STORE = "kontrol.board";
  const AUTO = "kontrol.board.auto";
  const MAX = 12;
  const PAGES = ["live", "game", "music"];
  const DEFAULT = {
    live: ["mic", "mute", "play", "panic", "lock", "volume"],
    game: ["mic", "volume", "mute", "play", "next", "lock", "lag"],
    music: ["play", "next", "volume", "mute"],
  };
  const FOLLOW = "kontrol.board.follow";
  const board = $("board");
  let wanted = null; // la page à montrer dès que les doigts sont au repos
  let page = PAGES.includes(localStorage.getItem("kontrol.board.page")) ? localStorage.getItem("kontrol.board.page") : "live";
  let editing = false;
  let awake = null;

  function load() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) || "{}");
      return Object.fromEntries(PAGES.map((p) => [p, (Array.isArray(v[p]) ? v[p] : DEFAULT[p]).filter((id) => typeof id === "string").slice(0, MAX)]));
    } catch {
      return DEFAULT;
    }
  }
  const change = (list) => (localStorage.setItem(STORE, JSON.stringify({ ...load(), [page]: list })), render());

  function render() {
    const tiles = window.kontrolTiles;
    const mine = load()[page];
    $("board-tabs").replaceChildren(
      ...PAGES.map((p) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: t(`board.${p}`) });
        b.dataset.page = p;
        b.setAttribute("aria-pressed", String(p === page));
        b.addEventListener("click", () => go(p));
        return b;
      }),
    );
    $("board-grid").replaceChildren(
      ...mine.filter(tiles.available).map((id) => {
        if (!editing) return tiles.tile(id, close);
        const b = el("button", { type: "button", className: "home-tile", textContent: `✕ ${tiles.label(id)}` });
        b.dataset.id = id;
        b.setAttribute("aria-label", t("hometiles.remove", { name: tiles.label(id) }));
        b.addEventListener("click", () => change(mine.filter((x) => x !== id)));
        return b;
      }),
    );
    $("board-add").hidden = !editing;
    $("board-edit").textContent = t(editing ? "hometiles.done" : "hometiles.edit");
    $("board-add").replaceChildren(
      ...(editing && mine.length < MAX ? tiles.all().filter((id) => !mine.includes(id) && tiles.available(id)) : []).map((id) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: `+ ${tiles.label(id)}` });
        b.dataset.id = id;
        b.addEventListener("click", () => change([...mine, id]));
        return b;
      }),
    );
  }
  function go(p) {
    page = p;
    wanted = null; // ton choix passe avant le changement automatique
    localStorage.setItem("kontrol.board.page", p);
    render();
  }
  async function open() {
    if (!session || !board.hidden) return;
    board.hidden = false;
    editing = false;
    [seen, wanted, readAt] = [undefined, null, 0];
    for (const part of document.querySelectorAll("body > .top, body > main, #tabbar, #fav-bar")) part.inert = true;
    render();
    awake = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
    if (board.hidden) awake?.release().catch(() => {});
  }
  function close() {
    if (board.hidden) return;
    board.hidden = true;
    for (const part of document.querySelectorAll("body > .top, body > main, #tabbar, #fav-bar")) part.inert = false;
    awake?.release().catch(() => {});
    awake = null;
  }
  window.kontrolBoardClose = close;
  $("board-open").addEventListener("click", open);
  $("board-close").addEventListener("click", close);
  $("board-edit").addEventListener("click", () => ((editing = !editing), render()));

  // Un doigt vers la gauche ou la droite : la page d'à côté.
  let from = null;
  board.addEventListener("touchstart", (e) => (from = !editing && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null), { passive: true });
  board.addEventListener("touchend", (e) => {
    if (!from) return;
    const [dx, dy] = [e.changedTouches[0].clientX - from[0], e.changedTouches[0].clientY - from[1]];
    from = null;
    const next = PAGES[PAGES.indexOf(page) + (dx < 0 ? 1 : -1)];
    if (next && Math.abs(dx) > 80 && Math.abs(dy) < Math.abs(dx) / 2) go(next);
  }, { passive: true });

  // ---------- changement automatique de page (en option) ----------
  // Un live, un jeu ou de la musique commence : la page qui va avec. Seulement
  // au changement (la page choisie au doigt reste), jamais pendant qu'un doigt
  // est posé ni dans les 10 s après un appui.
  const CALM_MS = 10_000;
  const READ_MS = 5_000;
  const follow = $("board-follow");
  follow.checked = localStorage.getItem(FOLLOW) === "1";
  follow.addEventListener("change", () => (follow.checked ? localStorage.setItem(FOLLOW, "1") : localStorage.removeItem(FOLLOW)));
  let fingers = 0;
  let touchedAt = 0;
  let seen; // ce qui se passait à la dernière lecture (null : rien)
  let readAt = 0;
  let reading = false;
  for (const ev of ["touchstart", "touchend", "touchcancel"]) document.addEventListener(ev, (e) => ([fingers, touchedAt] = [e.touches.length, Date.now()]), { capture: true, passive: true });
  for (const ev of ["click", "keydown"]) document.addEventListener(ev, () => (touchedAt = Date.now()), true);
  const calm = () => fingers === 0 && Date.now() - touchedAt >= CALM_MS;
  const following = () => follow.checked && !board.hidden && !editing && session && !document.hidden && !document.querySelector("dialog[open]");

  /** Le live d'abord, puis le jeu, puis la musique ; null : rien de tout ça. */
  async function happening() {
    const ask = async (module, action, yes) => modules.has(module) && yes(await callModule(module, action));
    if (await ask("stream", "status", (s) => s.live === "live")) return "live";
    if (await ask("system-status", "now", (s) => s.game === true)) return "game";
    if (await ask("now-playing", "now", (s) => s.playing === true)) return "music";
    return null;
  }
  async function followNow() {
    if (!following()) return;
    if (!reading && Date.now() - readAt >= READ_MS) {
      reading = true;
      readAt = Date.now();
      try {
        const now = await happening();
        if (now !== seen) [seen, wanted] = [now, now];
      } catch {
        // PC injoignable ou plus ancien : on ne sait pas, la page reste.
      } finally {
        reading = false;
      }
    }
    if (!wanted || !following() || !calm()) return;
    if (wanted !== page) {
      // Le choix gardé reste celui fait au doigt.
      page = wanted;
      render();
    }
    wanted = null;
  }
  setInterval(followNow, 1000);

  // Téléphone couché : le tableau s'ouvre, et se referme en le redressant.
  const lying = window.matchMedia("(orientation: landscape) and (max-height: 520px)");
  const auto = $("board-auto");
  auto.checked = localStorage.getItem(AUTO) === "1";
  auto.addEventListener("change", () => (auto.checked ? localStorage.setItem(AUTO, "1") : localStorage.removeItem(AUTO)));
  let byTurn = false;
  lying.addEventListener("change", () => {
    if (!auto.checked) return;
    // Jamais pendant qu'on écrit ou qu'une question est posée.
    if (lying.matches && !document.activeElement?.matches("input, textarea") && !document.querySelector("dialog[open]") && !document.body.matches(".live-open, .codex-open, .screen-big")) (byTurn = board.hidden), open();
    else if (!lying.matches && byTurn) (byTurn = false), close();
  });
})();
