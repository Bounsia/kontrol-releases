"use strict";
// Kontrol by Bounsia — appui long sur une carte : elle se soulève et suit le
// doigt. Relâchée sans bouger, elle ouvre son menu (Monter, Descendre, aide).
// Le rangement est celui de l'engrenage : Gear déplace, kontrolLayout garde.
//
// Le doigt posé peut aussi vouloir faire défiler : tant que la carte n'est pas
// soulevée, on ne retient rien. Après, on empêche la page de défiler ; il faut
// pour ça une écoute « non passive », posée dès le départ (l'iPhone ignore
// celle qu'on ajoute en cours de geste).
(() => {
  const HOLD_MS = 500;
  const SLOP_PX = 10;
  const main = document.querySelector("main");
  // Ce qui a son propre appui, son propre glissement ou un texte à copier.
  const OWN = "button, a, input, select, textarea, label, summary, audio, video, [contenteditable], [data-press], .mb-list, .notes-list, .kv-list, .search-results, .screen-frame, .editing";
  let finger = null; // le « pointerdown » du doigt posé
  let wait = null; // en attente de l'appui long
  let held = null; // carte tenue
  let swallow = null; // { card, at } : l'appui qui suit le lâcher ne compte pas

  const busy = () => !session || document.querySelector("dialog[open], .drawer.open, .kmenu, .bubble") || document.body.matches(".gear-on, .tiny, .live-open, .codex-open, .chat-full, .screen-big");
  const canMove = (card) => !document.body.classList.contains("simple") && window.kontrolLayout.canMove(card);
  const stopWait = () => {
    clearTimeout(wait?.timer);
    wait = null;
  };

  window.addEventListener("pointerdown", (e) => e.pointerType === "touch" && e.isPrimary && (finger = e), { capture: true, passive: true });

  main.addEventListener("touchstart", (e) => {
    stopWait();
    const card = e.target.closest("main > section[data-tab]");
    if (held || e.touches.length !== 1 || !card || busy() || e.target.closest(OWN)) return;
    wait = { card, x: e.touches[0].clientX, y: e.touches[0].clientY, timer: setTimeout(lift, HOLD_MS) };
  }, { passive: true });

  function lift() {
    const { card, x, y } = wait;
    wait = null;
    if (busy()) return;
    held = { card, x, y, moved: false, order: canMove(card) ? window.kontrolLayout.order() : null };
    haptic();
    if (!held.order) return;
    card.classList.add("lifted");
    Gear.grab(finger, card);
  }

  window.addEventListener("touchmove", (e) => {
    const p = e.touches[0];
    const far = (from) => Math.hypot(p.clientX - from.x, p.clientY - from.y) > SLOP_PX;
    if (wait && (e.touches.length > 1 || far(wait))) stopWait();
    if (!held) return;
    if (far(held)) held.moved = true;
    // La carte est tenue : ni défilement, ni glissement d'onglet, ni « tirer ».
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
  }, { capture: true, passive: false });

  function release(e) {
    stopWait();
    if (!held) return;
    const { card, moved, order } = held;
    held = null;
    swallow = { card, at: Date.now() };
    if (e.cancelable) e.preventDefault(); // pas d'appui en plus
    e.stopImmediatePropagation();
    card.classList.remove("lifted");
    if (!moved) {
      if (e.type === "touchend") openMenu(card);
      return;
    }
    if (order && window.kontrolLayout.order().join() !== order.join()) moveDone(order);
  }
  for (const ev of ["touchend", "touchcancel"]) window.addEventListener(ev, release, { capture: true, passive: false });
  window.addEventListener("scroll", stopWait, { passive: true });
  // Android ouvre son menu, l'iPhone sa loupe : pas pendant ce geste.
  window.addEventListener("contextmenu", (e) => (wait || held) && e.preventDefault(), true);
  window.addEventListener("click", (e) => {
    if (!swallow || Date.now() - swallow.at > 350 || !(swallow.card.contains(e.target) || e.target === $("press-menu"))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  function moveDone(before) {
    window.kontrolTabsRefresh?.();
    toast(t("layout.moved"), { duration: 6000, action: { label: t("undo.label"), run: () => window.kontrolLayout.setOrder(before) } });
  }

  // ---------- sans glisser : Monter, Descendre ----------
  let card = null;
  const near = (back) => {
    let n = card;
    do n = back ? n.previousElementSibling : n.nextElementSibling;
    while (n && !(canMove(n) && n.getClientRects().length));
    return n;
  };
  function openMenu(of) {
    card = of;
    $("press-move").hidden = !canMove(card);
    $("press-up").disabled = !near(true);
    $("press-down").disabled = !near(false);
    window.kontrolCardMenu(card);
  }
  for (const [id, back] of [["press-up", true], ["press-down", false]]) {
    $(id).addEventListener("click", () => {
      const before = window.kontrolLayout.order();
      const other = near(back);
      $("press-menu").close();
      if (!other) return;
      if (back) other.before(card);
      else other.after(card);
      window.kontrolLayout.setOrder(window.kontrolLayout.order());
      card.scrollIntoView({ block: "center" });
      moveDone(before);
    });
  }
})();
