// Engrenage : un seul bouton en haut à droite (mode avancé seulement) pour
// personnaliser l'affichage. Un appui fait passer l'écran en mode
// personnalisation : chaque carte visible montre des cases pour afficher ou
// masquer ses éléments (`data-part`). « Valider » ramène l'écran normal.
// Même fichier sur le PC et le téléphone (apps/commun) : chacun donne
// sa façon de lire et d'enregistrer la liste (`Gear.init`).
// Épingler : une carte rangée dans son thème peut aussi aller sur le tableau
// de bord (l'accueil du téléphone) ; chaque appli dit lesquelles
// (`store.pins`).
// Déplacer : pendant la personnalisation, chaque carte a une poignée « ⠿ » ;
// on la glisse (souris ou doigt) ou on la bouge aux flèches du clavier.
// L'ordre est gardé par chaque appli (`store.order`).
"use strict";

const Gear = (() => {
  let hidden = new Set(); // « carte.élément » masqués
  let store = null; // { load, save }
  let draft = null; // pendant la personnalisation
  let pinDraft = null; // cartes épinglées, pendant la personnalisation
  let bar = null;

  const keyOf = (part) => {
    const card = part.closest("section[id]");
    return card ? `${card.id}.${part.dataset.part}` : null;
  };

  const partsOf = (card) => [...card.querySelectorAll("[data-part]")].filter((p) => p.closest("section[id]") === card);

  /** Visible à l'écran, sans compter ce que l'engrenage cache lui-même. */
  const shown = (card) => !card.closest("[hidden]") && card.getClientRects().length > 0;

  function paint(set) {
    for (const part of document.querySelectorAll("[data-part]")) {
      const key = keyOf(part);
      part.classList.toggle("part-off", key !== null && set.has(key));
    }
  }

  function label(part) {
    const key = part.dataset.partLabel;
    return key ? t(key) : part.textContent.trim().slice(0, 40);
  }

  /** Une seule carte ouverte à la fois : les autres restent repliées. */
  function onlyOne(box) {
    box.addEventListener("toggle", () => {
      if (box.open) for (const d of document.querySelectorAll(".gear-panel details[open]")) if (d !== box) d.open = false;
    });
  }

  const canPin = (card) => Boolean(store?.pins?.can(card));
  const canMove = (card) => Boolean(store?.order?.can(card));
  let orderBefore = null;

  /** Les cartes déplaçables, dans l'ordre de la page. */
  const currentOrder = () => [...document.querySelectorAll("section[id]")].filter(canMove).map((c) => c.id);

  /** La carte voisine visible (avant ou après), dans le même bloc. */
  function neighbour(card, back) {
    let n = back ? card.previousElementSibling : card.nextElementSibling;
    while (n && !(canMove(n) && shown(n))) n = back ? n.previousElementSibling : n.nextElementSibling;
    return n;
  }

  function startDrag(e, card, handle, dropped) {
    if (e.button > 0) return;
    e.preventDefault();
    // Écouté sur toute la page : la carte bouge dans la page pendant le
    // glissement, et le navigateur perd alors la poignée de vue.
    const id = e.pointerId;
    card.classList.add("gear-dragging");
    let last = null; // évite l'aller-retour entre deux cartes de tailles différentes
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      ev.preventDefault();
      const edge = 70;
      const sc = store.order.scroller?.() ?? document.scrollingElement;
      if (ev.clientY < edge) sc.scrollBy(0, -16);
      else if (ev.clientY > window.innerHeight - edge) sc.scrollBy(0, 16);
      const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest("section[id]");
      if (!under || under === card) {
        last = null;
        return;
      }
      if (under === last || under.parentElement !== card.parentElement || !canMove(under)) return;
      last = under;
      if (card.compareDocumentPosition(under) & Node.DOCUMENT_POSITION_FOLLOWING) under.after(card);
      else under.before(card);
    };
    const end = (ev) => {
      if (ev.pointerId !== id) return;
      card.classList.remove("gear-dragging");
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      handle?.focus({ preventScroll: true });
      dropped?.();
    };
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  }

  /** « Monter » et « Descendre », pour qui ne peut pas glisser. */
  function stepButton(card, back) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `gear-step gear-${back ? "up" : "down"}`;
    b.textContent = back ? "↑" : "↓";
    b.setAttribute("aria-label", t(back ? "gear.up" : "gear.down"));
    b.addEventListener("click", () => {
      const n = neighbour(card, back);
      if (!n) return;
      if (back) n.before(card);
      else n.after(card);
      card.scrollIntoView({ block: "nearest" });
      b.focus({ preventScroll: true });
    });
    return b;
  }

  function handleFor(card) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gear-drag";
    b.textContent = `⠿ ${t("gear.move")}`;
    b.title = t("gear.move_hint");
    b.addEventListener("pointerdown", (e) => startDrag(e, card, b));
    b.addEventListener("keydown", (e) => {
      const back = e.key === "ArrowUp" || e.key === "ArrowLeft";
      if (!back && e.key !== "ArrowDown" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const n = neighbour(card, back);
      if (!n) return;
      if (back) n.before(card);
      else n.after(card);
      b.focus({ preventScroll: false });
    });
    return b;
  }

  function pinRow(card) {
    const row = document.createElement("label");
    row.className = "gear-row gear-pin";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.dataset.pin = card.id;
    box.checked = pinDraft.has(card.id);
    box.addEventListener("change", () => {
      if (box.checked) pinDraft.add(card.id);
      else pinDraft.delete(card.id);
    });
    const name = document.createElement("span");
    name.textContent = t(store.pins.label);
    row.append(box, name);
    return row;
  }

  function panelFor(card) {
    const box = document.createElement("div");
    box.className = "gear-panel";
    if (canMove(card) && (neighbour(card, true) || neighbour(card, false))) {
      const row = document.createElement("div");
      row.className = "gear-moves";
      row.append(handleFor(card), stepButton(card, true), stepButton(card, false));
      box.append(row);
    }
    if (!canPin(card) && !partsOf(card).length) return box;
    const more = document.createElement("details");
    more.className = "gear-more";
    const head = document.createElement("summary");
    head.textContent = t("gear.options");
    more.append(head);
    onlyOne(more);
    box.append(more);
    if (canPin(card)) more.append(pinRow(card));
    if (!partsOf(card).length) return box;
    const title = document.createElement("p");
    title.className = "gear-title";
    title.textContent = t("gear.show");
    more.append(title);
    for (const part of partsOf(card)) {
      const key = keyOf(part);
      const row = document.createElement("label");
      row.className = "gear-row";
      const box2 = document.createElement("input");
      box2.type = "checkbox";
      box2.checked = !draft.has(key);
      box2.addEventListener("change", () => {
        if (box2.checked) draft.delete(key);
        else draft.add(key);
        paint(draft);
      });
      const name = document.createElement("span");
      name.textContent = label(part);
      row.append(box2, name);
      more.append(row);
    }
    return box;
  }

  function open(only) {
    if (draft) return;
    draft = new Set(hidden);
    pinDraft = new Set(readPins());
    orderBefore = currentOrder();
    keepPlaces();
    document.body.classList.add("gear-on");
    const cards = [...document.querySelectorAll("section[id]")].filter((c) => (partsOf(c).length || canPin(c) || canMove(c)) && shown(c));
    for (const card of cards) {
      const panel = panelFor(card);
      const head = card.querySelector(":scope > h2, :scope > .home-head");
      if (head) head.after(panel);
      else card.prepend(panel);
      if (card === only && panel.querySelector("details")) panel.querySelector("details").open = true;
    }
    bar = document.createElement("div");
    bar.className = "gear-bar";
    bar.setAttribute("role", "toolbar");
    const hint = document.createElement("span");
    hint.textContent = cards.length ? t("gear.hint") : t("gear.nothing");
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "gear-reset";
    reset.textContent = t("gear.reset");
    reset.addEventListener("click", () => {
      draft.clear();
      paint(draft);
      // Les cases épinglées reviennent à l'état de départ, pas « toutes cochées ».
      pinDraft = new Set(store.pins?.defaults?.() ?? readPins());
      for (const b of document.querySelectorAll(".gear-panel input")) {
        b.checked = b.dataset.pin ? pinDraft.has(b.dataset.pin) : true;
      }
      restoreOrder();
    });
    const done = document.createElement("button");
    done.type = "button";
    done.className = "gear-done";
    done.textContent = t("gear.done");
    done.addEventListener("click", close);
    const undo = document.createElement("button");
    undo.type = "button";
    undo.className = "gear-reset";
    undo.textContent = t("confirm.cancel");
    undo.addEventListener("click", cancel);
    bar.append(hint, reset, undo, done);
    document.body.append(bar);
    done.focus({ preventScroll: true });
    if (only instanceof Element) only.scrollIntoView({ block: "center" });
  }

  function readPins() {
    try {
      const list = store?.pins?.load();
      return Array.isArray(list) ? list.filter((k) => typeof k === "string") : [];
    } catch {
      return [];
    }
  }

  // Où était chaque carte à l'ouverture : [carte, sa voisine d'avant].
  let places = [];
  const keepPlaces = () => (places = [...document.querySelectorAll("section[id]")].filter(canMove).map((c) => [c, c.parentElement, [...c.parentElement.children]]));
  /** Remet chaque bloc dans l'ordre qu'il avait à l'ouverture. */
  function restoreOrder() {
    for (const [parent, kids] of new Map(places.map(([, p, k]) => [p, k]))) {
      for (const kid of kids) if (kid.parentElement === parent) parent.append(kid);
    }
  }

  /** Échap ou « Annuler » : rien n'est gardé. */
  function cancel() {
    if (!draft) return;
    draft = new Set(hidden);
    pinDraft = new Set(readPins());
    if (currentOrder().join() !== orderBefore.join()) restoreOrder();
    close();
  }

  async function close() {
    if (!draft) return;
    const next = draft;
    const pins = pinDraft;
    draft = null;
    pinDraft = null;
    for (const p of document.querySelectorAll(".gear-panel")) p.remove();
    for (const c of document.querySelectorAll(".gear-dragging")) c.classList.remove("gear-dragging");
    bar?.remove();
    bar = null;
    document.body.classList.remove("gear-on");
    const changed = next.size !== hidden.size || [...next].some((k) => !hidden.has(k));
    hidden = next;
    paint(hidden);
    const order = currentOrder();
    const moved = store?.order && (order.length !== orderBefore.length || order.some((id, i) => id !== orderBefore[i]));
    orderBefore = null;
    if (moved) {
      try {
        await store.order.save(order);
        window.KontrolSucces?.hit("deco");
      } catch {
        // Pas enregistré : l'ordre reste à l'écran jusqu'à la prochaine ouverture.
      }
    }
    const before = readPins();
    const pinsChanged = store?.pins && (pins.size !== before.length || before.some((id) => !pins.has(id)));
    if (changed) {
      try {
        await store.save([...hidden].sort());
      } catch {
        // Pas enregistré : l'écran garde le choix jusqu'à la prochaine ouverture.
      }
    }
    if (pinsChanged) {
      // Les anciennes épinglées gardent leur place, les nouvelles vont à la fin.
      const list = [...before.filter((id) => pins.has(id)), ...[...pins].filter((id) => !before.includes(id))];
      try {
        await store.pins.save(list);
      } catch {
        // Pas enregistré : les cartes restent où elles étaient.
      }
    }
  }

  return {
    /**
     * `button` : l'engrenage ; `store` : { load() → liste, save(liste) }, et
     * en option `pins` : { label (clé du texte), can(carte), load() → ids,
     * save(ids) } pour épingler des cartes, et `order` : { can(carte),
     * save(ids), scroller?() } pour les déplacer.
     */
    async init(button, s) {
      store = s;
      try {
        const list = await store.load();
        hidden = new Set(Array.isArray(list) ? list.filter((k) => typeof k === "string") : []);
      } catch {
        hidden = new Set();
      }
      paint(hidden);
      button?.addEventListener("click", () => (draft ? close() : open()));
      document.addEventListener("keydown", (e) => e.key === "Escape" && !document.querySelector("dialog[open]") && cancel());
    },
    /** La liste a changé ailleurs (restauration, autre fenêtre). */
    set(list) {
      hidden = new Set(list);
      if (!draft) paint(hidden);
    },
    close,
    /** Personnaliser une carte précise (menu « … » de la carte). */
    openFor(card) {
      if (!draft) open(card);
    },
    /** Déplacer une carte en la tenant par son titre, sans l'engrenage. */
    grab(e, card) {
      if (draft || !canMove(card)) return;
      const before = currentOrder().join();
      startDrag(e, card, null, () => {
        const now = currentOrder();
        if (now.join() !== before) Promise.resolve(store.order.save(now)).catch(() => {});
      });
    },
    /**
     * Range les cartes d'un bloc dans l'ordre de `ids`, chacune à une place
     * déjà occupée par une carte de la liste : les autres ne bougent pas.
     * Une carte absente de la liste garde sa place.
     */
    applyOrder(container, ids) {
      const rank = new Map(ids.map((id, i) => [id, i]));
      const items = [...container.children].filter((c) => rank.has(c.id));
      const sorted = [...items].sort((a, b) => rank.get(a.id) - rank.get(b.id));
      if (sorted.every((c, i) => c === items[i])) return;
      const marks = items.map((c) => {
        const m = document.createComment("");
        c.before(m);
        return m;
      });
      marks.forEach((m, i) => m.replaceWith(sorted[i]));
    },
    get open() {
      return draft !== null;
    },
  };
})();
