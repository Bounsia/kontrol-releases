"use strict";
// Kontrol by Bounsia — confort du téléphone : visite en 3 bulles, glisser
// d'un onglet à l'autre, capture à pincer et à tourner, un seul lecteur de
// musique, recherche des cartes et des boutons dans le Codex. Rien ici ne
// parle au PC directement.

(() => {
  const main = document.querySelector("main");
  const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  const busy = () => document.querySelector("dialog[open], .drawer.open, .kmenu") || document.body.matches(".live-open, .codex-open, .gear-on, .chat-full");

  // ---------- réglages d'ici ----------
  const option = (id, key, changed) => {
    const box = $(id);
    box.checked = localStorage.getItem(key) === "1";
    box.addEventListener("change", () => {
      if (box.checked) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
      changed?.();
    });
    return () => box.checked;
  };
  option("hold-on", "kontrol.hold", () => window.dispatchEvent(new Event("kontrol-hold")));
  const gearsOn = option("gears-on", "kontrol.gears", () => window.kontrolGears?.forget());
  window.kontrolGearsOn = gearsOn;
  const swipeOn = option("swipe-tabs", "kontrol.swipe");
  const hideOn = option("swipe-hide", "kontrol.swipehide");
  // Le même geste : un seul des deux à la fois.
  for (const [a, b] of [["swipe-tabs", "swipe-hide"], ["swipe-hide", "swipe-tabs"]]) $(a).addEventListener("change", () => $(a).checked && $(b).checked && $(b).click());
  let hideFrom = null;
  main.addEventListener("touchstart", (e) => {
    const card = e.target.closest("main > section[id]");
    const p = e.touches[0];
    hideFrom = hideOn() && e.touches.length === 1 && card && !busy() && p.clientX > 30 && !scrolls(e.target) && !e.target.closest("button") && window.kontrolLayout.canHide(card.id) ? [card, p.clientX, p.clientY] : null;
  }, { passive: true });
  main.addEventListener("touchend", (e) => {
    if (!hideFrom) return;
    const [card, x, y] = hideFrom;
    hideFrom = null;
    const [dx, dy] = [e.changedTouches[0].clientX - x, e.changedTouches[0].clientY - y];
    if (dx > -100 || Math.abs(dy) > -dx / 2) return;
    window.kontrolLayout.hide(card.id, true);
    toast(t("settings.card_hidden", { name: card.querySelector("h2")?.textContent.trim() ?? "" }), { duration: 6000, action: { label: t("undo.label"), run: () => window.kontrolLayout.hide(card.id, false) } });
  }, { passive: true });
  $("set-favs").addEventListener("click", () => window.kontrolHomeEdit?.());
  $("about-tour").addEventListener("click", () => tour(true));

  // ---------- glisser d'un onglet à l'autre (en option) ----------
  let from = null;
  const scrolls = (n) => n.closest("input, select, textarea, .mb-list, .notes-list, .screen-frame, .chips, .toast") || [...parents(n)].some((p) => p.scrollWidth > p.clientWidth + 4 && getComputedStyle(p).overflowX !== "visible");
  function* parents(n) {
    for (let p = n; p && p !== main; p = p.parentElement) yield p;
  }
  main.addEventListener("touchstart", (e) => {
    const p = e.touches[0];
    from = swipeOn() && e.touches.length === 1 && !busy() && p.clientX > 30 && !scrolls(e.target) ? [p.clientX, p.clientY] : null;
  }, { passive: true });
  main.addEventListener("touchend", (e) => {
    if (!from) return;
    const p = e.changedTouches[0];
    const dx = p.clientX - from[0];
    const dy = p.clientY - from[1];
    from = null;
    if (Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) / 2) return;
    const tabs = [...document.querySelectorAll("#tabbar [data-go]")].map((b) => b.dataset.go);
    const at = tabs.indexOf(document.body.dataset.tab);
    const next = tabs[at + (dx < 0 ? 1 : -1)];
    if (at >= 0 && next) window.kontrolTabsGo(next);
  }, { passive: true });

  // ---------- deux doigts vers le bas ou le haut : le son du PC (en option) ----------
  const twoFingers = option("two-fingers", "kontrol.twofingers");
  let pair = null;
  main.addEventListener("touchstart", (e) => {
    pair = twoFingers() && e.touches.length === 2 && modules.has("media") && !busy() && !e.target.closest(".screen-frame") ? [...e.touches].map((p) => p.clientY) : null;
  }, { passive: true });
  main.addEventListener("touchmove", (e) => {
    if (!pair || e.touches.length !== 2) return;
    // Les deux doigts dans le même sens : un pincement ne compte pas.
    const moves = [...e.touches].map((p, i) => p.clientY - pair[i]);
    const down = moves.every((d) => d > 80);
    if (!down && !moves.every((d) => d < -80)) return;
    pair = null;
    haptic();
    callModule("media", "set_mute", { muted: down }).then(() => toast(t(down ? "undo.sound_off" : "undo.sound_on")), handleError);
  }, { passive: true });
  main.addEventListener("touchend", () => (pair = null), { passive: true });

  // ---------- grandes ou petites tuiles ----------
  const size = $("tile-size");
  const saved = localStorage.getItem("kontrol.tiles");
  size.value = ["small", "big"].includes(saved) ? saved : "normal";
  document.body.dataset.tiles = size.value;
  size.addEventListener("change", () => {
    document.body.dataset.tiles = size.value;
    if (size.value === "normal") localStorage.removeItem("kontrol.tiles");
    else localStorage.setItem("kontrol.tiles", size.value);
  });

  // ---------- capture d'écran : pincer, faire glisser, plein écran ----------
  const frame = $("screen-frame");
  const image = $("screen-image");
  let zoom = 1;
  const setZoom = (z, at) => {
    const next = Math.min(6, Math.max(1, z));
    const box = frame.getBoundingClientRect();
    const x = (at?.[0] ?? box.left + box.width / 2) - box.left;
    const y = (at?.[1] ?? box.top + box.height / 2) - box.top;
    const rx = (frame.scrollLeft + x) / zoom;
    const ry = (frame.scrollTop + y) / zoom;
    zoom = next;
    image.style.width = `${zoom * 100}%`;
    image.style.maxWidth = "none";
    frame.scrollLeft = rx * zoom - x;
    frame.scrollTop = ry * zoom - y;
  };
  let pinch = null;
  const spread = (t2) => Math.hypot(t2[0].clientX - t2[1].clientX, t2[0].clientY - t2[1].clientY);
  frame.addEventListener("touchstart", (e) => {
    if (e.touches.length === 2) pinch = { start: spread(e.touches), zoom };
  }, { passive: true });
  frame.addEventListener("touchmove", (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const mid = [(e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2];
    setZoom((pinch.zoom * spread(e.touches)) / pinch.start, mid);
  }, { passive: false });
  frame.addEventListener("touchend", (e) => e.touches.length < 2 && (pinch = null));
  // Deux appuis rapprochés : agrandir ici, ou revenir en entier.
  let tapped = 0;
  frame.addEventListener("click", (e) => {
    const twice = Date.now() - tapped < 350;
    tapped = twice ? 0 : Date.now();
    if (twice) setZoom(zoom > 1 ? 1 : 2.5, [e.clientX, e.clientY]);
  });
  const full = $("screen-full");
  const setFull = (on) => {
    document.body.classList.toggle("screen-big", on);
    full.textContent = t(on ? "screen.full_close" : "screen.full");
    setZoom(1);
  };
  full.addEventListener("click", () => setFull(!document.body.classList.contains("screen-big")));
  document.addEventListener("keydown", (e) => e.key === "Escape" && setFull(false));
  new MutationObserver(() => {
    // Capture effacée (verrouillage) : le plein écran se ferme avec elle.
    if ($("screen-view").hidden && document.body.classList.contains("screen-big")) setFull(false);
  }).observe($("screen-view"), { attributes: true, attributeFilter: ["hidden"] });

  // ---------- un seul lecteur de musique ----------
  // « Son et musique » et « En cours de lecture » allumés ensemble : une
  // seule carte, avec la pochette au-dessus et un seul jeu de boutons.
  const np = document.querySelector("#x-now-playing .np");
  const npHome = $("x-now-playing");
  function onePlayer() {
    const both = modules.has("media") && modules.has("now-playing");
    if (both === (np.parentElement !== npHome)) return;
    document.body.classList.toggle("one-player", both);
    if (both) {
      np.dataset.extra = "";
      np.dataset.module = "now-playing";
      $("media").querySelector("h2").after(np);
      if (modules.has("spotify")) $("np-body").append($("sp-like"));
    } else {
      delete np.dataset.extra;
      delete np.dataset.module;
      npHome.append(np);
      $("sp-now").after($("sp-like"));
    }
  }

  // ---------- la recherche trouve aussi les cartes, boutons et réglages ----------
  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function places() {
    const out = [];
    const go = (node, tab) => () => {
      closeCodex();
      window.kontrolTabsGo?.(tab);
      node.classList.remove("folded");
      setTimeout(() => node.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }), 60);
      node.classList.remove("flash");
      void node.offsetWidth;
      node.classList.add("flash", "sought");
      setTimeout(() => node.classList.remove("sought"), 4000);
    };
    for (const card of main.querySelectorAll(":scope > section[data-tab]")) {
      if (card.hidden || card.classList.contains("pc-off")) continue;
      const title = card.querySelector("h2")?.textContent.trim();
      if (title && card.id !== "about") out.push({ name: title, kind: t(`tabs.${card.dataset.tab}`), run: go(card, card.dataset.tab) });
      for (const b of card.querySelectorAll(".tile, .macro-btn")) {
        const name = (b.querySelector(".macro-name") ?? b.querySelector("span:not(.sub):not(.screens):not(.macro-ico)") ?? b).textContent.trim();
        if (name) out.push({ name, kind: title ?? "", run: go(b, card.dataset.tab) });
      }
    }
    for (const row of document.querySelectorAll("#about .set-card :is(label, button)")) {
      const name = (row.querySelector("strong") ?? row).textContent.trim();
      if (name) out.push({ name, kind: t("tabs.settings"), run: go(row, "settings") });
    }
    return out;
  }
  window.kontrolCodexApp = (query) => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const found = session && words.length ? places().filter((p) => words.every((w) => fold(`${p.name} ${p.kind}`).includes(w))).slice(0, 6) : [];
    $("codex-app").hidden = !found.length;
    $("codex-app-list").replaceChildren(
      ...found.map((p) => {
        const b = el("button", { type: "button", className: "app-hit" }, el("strong", { textContent: p.name }), el("span", { className: "sub", textContent: p.kind }));
        b.addEventListener("click", p.run);
        return el("li", {}, b);
      }),
    );
  };

  // ---------- trois bulles, la première fois ----------
  const TOUR_KEY = "kontrol.tour.phone";
  function tour(again = false) {
    if (!again && (localStorage.getItem(TOUR_KEY) || busy() || document.body.classList.contains("simple"))) return;
    localStorage.setItem(TOUR_KEY, "1");
    window.kontrolTabsGo?.("home");
    const steps = [["home-tiles", "tour.phone.tiles"], ["tabbar", "tour.phone.tabs"], ["codex-open", "tour.phone.help"]].filter(([id]) => !$(id).hidden);
    let i = 0;
    const bubble = el("div", { className: "bubble" });
    bubble.setAttribute("role", "dialog");
    bubble.setAttribute("aria-label", t("settings.tour"));
    const end = () => {
      bubble.remove();
      document.querySelectorAll(".tour-on").forEach((n) => n.classList.remove("tour-on"));
    };
    const show = () => {
      document.querySelectorAll(".tour-on").forEach((n) => n.classList.remove("tour-on"));
      if (i >= steps.length || !session) return end();
      const target = $(steps[i][0]);
      target.classList.add("tour-on");
      const next = el("button", { type: "button", className: "pill", textContent: t(i === steps.length - 1 ? "tour.phone.end" : "tour.phone.next") });
      const skip = el("button", { type: "button", className: "pill ghost", textContent: t("tour.phone.skip") });
      next.addEventListener("click", () => (i++, show()));
      skip.addEventListener("click", end);
      bubble.replaceChildren(el("p", { textContent: t(steps[i][1]) }), el("div", { className: "bubble-row" }, ...(i < steps.length - 1 ? [skip] : []), next));
      const r = target.getBoundingClientRect();
      const low = r.top > innerHeight / 2;
      bubble.style.top = low ? "auto" : `${Math.min(r.bottom + 12, innerHeight * 0.55)}px`;
      bubble.style.bottom = low ? `${innerHeight - r.top + 12}px` : "auto";
      next.focus({ preventScroll: true });
    };
    document.body.append(bubble);
    show();
  }

  window.kontrolEntered = () => {
    onePlayer();
    showAway().catch(() => {});
    setTimeout(() => session && tour(), 1200);
  };
  window.kontrolOnePlayer = onePlayer;
  window.kontrolTour = tour;
})();
