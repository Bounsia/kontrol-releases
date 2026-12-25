"use strict";
// Kontrol by Bounsia — petits outils communs au PC et au téléphone : icônes
// des boutons, menu « … », question, liste qu'on range en glissant, étapes
// d'un « Enregistré ». Un seul original
// (apps/commun), copié pour chacun à la compilation. Chargé avant extras.js ; se sert de t() et toast() de l'appli.

const Commun = (() => {
  const NS = "http://www.w3.org/2000/svg";

  // ---------- icônes au trait (grille de 24) ----------
  const ICONS = {
    play: "M7 5v14l11-7z",
    gamepad: "M7 8h10a4 4 0 0 1 4 4v2a3 3 0 0 1-5.5 1.6L15 15H9l-.5.6A3 3 0 0 1 3 14v-2a4 4 0 0 1 4-4zM7.5 10.5v3M6 12h3M15.5 11h.01M17.5 13h.01",
    chat: "M4 5h16v11H9l-5 4z",
    music: "M9 18V6l10-2v11M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    video: "M4 6h11v12H4zM15 10l5-3v10l-5-3z",
    folder: "M3 6h6l2 2h10v11H3z",
    globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
    moon: "M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z",
    sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
    star: "M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7z",
    heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
    camera: "M4 8h4l1.5-2.5h5L16 8h4v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    live: "M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7.5 7.5a6.5 6.5 0 0 0 0 9M16.5 7.5a6.5 6.5 0 0 1 0 9M4.8 4.8a10 10 0 0 0 0 14.4M19.2 4.8a10 10 0 0 1 0 14.4",
    bolt: "M13 3L5 13h6l-1 8 8-11h-6z",
    tools: "M14.5 5.5a4 4 0 0 0-5 5L4 16v4h4l5.5-5.5a4 4 0 0 0 5-5L16 12l-3-1-1-3z",
    file: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
    image: "M4 5h16v14H4zM8.5 9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM4 17l5-4 3 2 4-4 4 4",
    archive: "M4 5h16v4H4zM5 9h14v11H5zM10 13h4",
    home: "M4 11l8-7 8 7v9h-6v-6h-4v6H4z",
    sound: "M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11",
    screen: "M3 5h18v11H3zM9 20h6M12 16v4",
    keys: "M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8",
    light: "M9 18h6M10 21h4M8.5 15a6 6 0 1 1 7 0v1h-7z",
    phone: "M7 2h10v20H7zM11 18.5h2",
    plus: "M12 5v14M5 12h14",
    bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    cog: "M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0z",
    book: "M5 4h14v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12",
    cup: "M7 4h10v6a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 15v4M8 20h8",
    refresh: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    pencil: "M4 20l1-4L16 5l3 3L8 19z",
    chart: "M4 20h16M7 16v-5M12 16V6M17 16v-8",
    menu: "M4 7h16M4 12h16M4 17h16",
  };
  /** Celles qu'on propose pour un bouton, une macro. */
  const CHOICES = ["play", "gamepad", "chat", "music", "video", "live", "camera", "globe", "folder", "file", "tools", "keys", "screen", "sound", "light", "bolt", "moon", "sun", "star", "heart", "home", "cup"];
  const COLORS = ["#e8702a", "#e5484d", "#ff5fa2", "#9146ff", "#3b82f6", "#22b8cf", "#35b36a", "#f0c05a"];

  function icon(name, className = "ico") {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", className);
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", ICONS[name] ?? ICONS.play);
    if (name === "more") svg.style.strokeWidth = "3.2";
    svg.append(p);
    return svg;
  }

  const make = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };

  /** Un texte foncé ou clair selon la couleur du dessous. */
  function inkOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return lum > 140 ? "#121212" : "#ffffff";
  }
  /** Donne à un bouton la couleur choisie (ou la lui retire). */
  function dress(button, color) {
    button.classList.toggle("dressed", Boolean(color));
    button.style.setProperty("--own", color || "transparent");
    button.style.setProperty("--own-ink", color ? inkOn(color) : "inherit");
  }

  // ---------- menu « … » ----------
  let menu = null;
  function closeMenu(back = false) {
    if (!menu) return;
    const { box, from } = menu;
    menu = null;
    box.remove();
    document.removeEventListener("pointerdown", outside, true);
    from?.setAttribute?.("aria-expanded", "false");
    if (back) from?.focus?.({ preventScroll: true });
  }
  const outside = (e) => menu && !menu.box.contains(e.target) && closeMenu();

  /** Ouvre un petit menu près de `from` (un élément, ou {x, y}). `items` :
   *  { label, run, icon?, danger?, disabled?, checked?, more? (sous-liste) }. */
  function openMenu(from, items, title = "", note = "") {
    closeMenu();
    const box = make("div", { className: "kmenu" });
    box.setAttribute("role", "menu");
    if (title) {
      box.setAttribute("aria-label", title);
      box.append(make("p", { className: "kmenu-title", textContent: title }));
    }
    if (note) box.append(make("p", { className: "kmenu-note", textContent: note }));
    for (const it of items.filter(Boolean)) {
      const b = make("button", { type: "button", className: `kmenu-item${it.danger ? " danger" : ""}`, disabled: Boolean(it.disabled) });
      b.setAttribute("role", "menuitem");
      if (it.icon) b.append(icon(it.icon));
      b.append(make("span", { textContent: it.label }));
      if (it.checked) b.classList.add("on");
      b.addEventListener("click", () => {
        if (it.more) return openMenu(from, it.more, it.label);
        closeMenu(true);
        it.run?.();
      });
      box.append(b);
    }
    // Dans une fenêtre ouverte, le menu doit être au-dessus d'elle.
    (document.querySelector("dialog[open]") ?? document.body).append(box);
    const r = typeof from.getBoundingClientRect === "function" ? from.getBoundingClientRect() : { left: from.x, right: from.x, top: from.y, bottom: from.y };
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8));
    const top = r.bottom + h + 12 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    menu = { box, from: from.focus ? from : null };
    from.setAttribute?.("aria-expanded", "true");
    document.addEventListener("pointerdown", outside, true);
    box.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
    box.addEventListener("keydown", (e) => {
      if (e.key === "Escape" || e.key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        return closeMenu(true);
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = [...box.querySelectorAll("button:not(:disabled)")];
      const at = all.indexOf(document.activeElement);
      all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
    });
  }

  // ---------- question, dans la fenêtre de Kontrol ----------
  function ask({ title, body = "", yes, danger = false, content = null }) {
    return new Promise((resolve) => {
      const no = make("button", { type: "button", className: "btn ghost", textContent: t("confirm.cancel") });
      const ok = make("button", { type: "button", className: danger ? "btn danger" : "btn", textContent: yes });
      const h = make("h2", { textContent: title });
      const dialog = make("dialog", { className: "sheet kask" }, h, ...(body ? [make("p", { textContent: body })] : []), ...(content ? [content] : []), make("div", { className: "sheet-actions" }, no, ok));
      dialog.setAttribute("aria-label", title);
      const done = (answer) => {
        dialog.close();
        dialog.remove();
        resolve(answer);
      };
      ok.addEventListener("click", () => done(true));
      no.addEventListener("click", () => done(false));
      dialog.addEventListener("cancel", (e) => {
        e.preventDefault();
        done(false);
      });
      dialog.addEventListener("click", (e) => e.target === dialog && done(false));
      document.body.append(dialog);
      dialog.showModal();
      // Une longue question se lit depuis le haut.
      no.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    });
  }

  // ---------- ranger une liste en la glissant ----------
  /** Une poignée « ⠿ » qui déplace `row` parmi les enfants de sa liste.
   *  `moved(de, à)` est appelé quand on relâche, si la place a changé.
   *  Au clavier : flèches haut et bas sur la poignée. */
  function grip(row, moved) {
    const b = make("button", { type: "button", className: "kgrip", textContent: "⠿", title: t("gear.move_hint") });
    b.setAttribute("aria-label", t("gear.move"));
    const rows = () => [...row.parentElement.children].filter((n) => n.querySelector(".kgrip"));
    b.addEventListener("keydown", (e) => {
      const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!by) return;
      e.preventDefault();
      const at = rows().indexOf(row);
      if (at + by >= 0 && at + by < rows().length) moved(at, at + by);
    });
    b.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      const start = rows().indexOf(row);
      let last = null;
      row.classList.add("kdrag");
      const move = (ev) => {
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const target = rows().find((r) => r !== row && r.contains(under));
        if (!target) return void (last = null);
        // Entrer sur une ligne suffit à prendre sa place ; `last` évite
        // l'aller-retour entre deux lignes de tailles différentes.
        if (target === last) return;
        last = target;
        const down = row.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
        row.parentElement.insertBefore(row, down ? target.nextSibling : target);
      };
      const end = () => {
        row.classList.remove("kdrag");
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", end);
        document.removeEventListener("pointercancel", end);
        const now = rows().indexOf(row);
        if (now !== start) moved(start, now);
      };
      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", end);
      document.addEventListener("pointercancel", end);
    });
    return b;
  }
  /** Déplace un élément d'un tableau, sur place. */
  const shift = (list, from, to) => list.splice(to, 0, ...list.splice(from, 1));

  // ---------- icône et couleur d'un bouton ----------
  /** Un bouton qui montre l'allure choisie et ouvre le choix. `target` a
   *  `icon` et `color` ; `changed()` après chaque choix. */
  function lookButton(target, changed, { icons = true } = {}) {
    const b = make("button", { type: "button", className: "icon-btn klook", title: t("look.pick") });
    b.setAttribute("aria-label", t("look.pick"));
    b.setAttribute("aria-haspopup", "dialog");
    const paint = () => {
      b.replaceChildren(icons ? icon(target.icon ?? "play") : make("span", { className: "kdot" }));
      dress(b, target.color);
    };
    paint();
    b.addEventListener("click", () => {
      const pop = make("div", { className: "kmenu klook-menu" });
      const swatches = (list, current, draw, pick) =>
        make("div", { className: "klook-row" }, ...list.map((v) => {
          const s = make("button", { type: "button", className: "klook-one" }, draw(v));
          s.setAttribute("aria-label", v === null ? t("look.none") : t(v.startsWith("#") ? "look.color" : "look.icon", { n: v }));
          s.setAttribute("aria-pressed", String((current ?? null) === v));
          s.addEventListener("click", () => {
            pick(v);
            paint();
            changed();
            closeMenu(true);
          });
          return s;
        }));
      const dot = (v) => {
        const d = make("span", { className: v ? "kdot" : "kdot none" });
        d.style.setProperty("--own", v ?? "transparent");
        return d;
      };
      if (icons) pop.append(swatches(CHOICES, target.icon, (v) => icon(v), (v) => (target.icon = v)));
      pop.append(swatches([null, ...COLORS], target.color, dot, (v) => (v ? (target.color = v) : delete target.color)));
      closeMenu();
      (document.querySelector("dialog[open]") ?? document.body).append(pop);
      const r = b.getBoundingClientRect();
      pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8))}px`;
      pop.style.top = `${r.bottom + pop.offsetHeight + 12 > innerHeight ? Math.max(8, r.top - pop.offsetHeight - 6) : r.bottom + 6}px`;
      menu = { box: pop, from: b };
      document.addEventListener("pointerdown", outside, true);
      pop.addEventListener("keydown", (e) => e.key === "Escape" && (e.stopPropagation(), closeMenu(true)));
      pop.querySelector("button").focus();
    });
    return b;
  }

  // ---------- « Enregistré » ----------
  /** Un petit « Enregistré » qui s'efface tout seul, à côté du réglage. */
  function saved(node) {
    if (!node) return;
    let mark = node.parentElement?.querySelector(":scope > .ksaved");
    if (!mark) {
      mark = make("span", { className: "ksaved" });
      mark.setAttribute("role", "status");
      node.after(mark);
    }
    mark.textContent = t("saved.ok");
    mark.classList.add("on");
    clearTimeout(mark.timer);
    mark.timer = setTimeout(() => {
      mark.classList.remove("on");
      mark.textContent = "";
    }, 1800);
  }

  /** Appui long (0,5 s sans bouger) ou clic droit. */
  function longPress(node, run) {
    let timer = null;
    let from = null;
    const stop = () => clearTimeout(timer);
    node.dataset.press = "1"; // a déjà son appui long
    node.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      from = [e.clientX, e.clientY];
      const at = { x: e.clientX, y: e.clientY, target: e.target };
      stop();
      timer = setTimeout(() => {
        node.dataset.long = "1";
        setTimeout(() => delete node.dataset.long, 700);
        if (typeof haptic === "function") haptic();
        run(at);
      }, 500);
    });
    node.addEventListener("pointermove", (e) => from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10 && stop());
    for (const ev of ["pointerup", "pointercancel", "pointerleave", "scroll"]) node.addEventListener(ev, stop, { passive: true });
    node.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (!node.dataset.long && e.pointerType !== "touch") run({ x: e.clientX, y: e.clientY, target: e.target });
    });
    // L'appui long ne doit pas aussi compter comme un appui.
    node.addEventListener("click", (e) => {
      if (!node.dataset.long) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      delete node.dataset.long;
    }, true);
  }

  // ---------- « C'est quoi ? » ----------
  // Appui long au téléphone, clic droit sur le PC : les mêmes textes.
  const WHAT = [["[data-power=lock]", "lock"], ["[data-power=sleep]", "sleep"], ["#panic", "panic"], ["[data-media=mute]", "mute"], ["[data-media=play_pause], #np-toggle", "play"], ["#mic-toggle", "mic"], ["[data-awake]", "awake"], ["#clip-get", "clip_get"], ["#clip-send, #clip-paste", "clip_send"]];
  /** Le texte d'un bouton : le sien, sinon celui de son module, sinon rien. */
  function whatIs(button, module) {
    const own = WHAT.find(([sel]) => button.matches(sel))?.[1];
    return own ? t(`what.${own}`) : module ? t(`module.${module.replaceAll("-", "_")}.description`) : "";
  }
  const nameOf = (button) => (button.getAttribute("aria-label") || button.querySelector("span")?.textContent || button.textContent).trim();

  // Mode daltonien : bleu, jaune et orange au lieu de vert, jaune et rouge,
  // et une forme ou un signe en plus. Choisi sur chaque appareil.
  const CB_KEY = "kontrol.cb";
  const colorBlind = {
    get: () => document.documentElement.classList.contains("cb"),
    set(on) {
      document.documentElement.classList.toggle("cb", on);
      try {
        if (on) localStorage.setItem(CB_KEY, "1");
        else localStorage.removeItem(CB_KEY);
      } catch {}
    },
  };
  try {
    document.documentElement.classList.toggle("cb", localStorage.getItem(CB_KEY) === "1");
  } catch {}
  document.addEventListener("DOMContentLoaded", () => {
    const box = document.getElementById("color-blind");
    if (!box) return;
    box.checked = colorBlind.get();
    box.addEventListener("change", () => colorBlind.set(box.checked));
  });

  // Mode présentation : ce qui est privé (notes, fichiers, textes, historique)
  // disparaît de l'écran, avec un bandeau pour l'arrêter. Rien n'est effacé.
  const SHOW_KEY = "kontrol.present";
  function present(on) {
    document.body.classList.toggle("presenting", on);
    try {
      if (on) localStorage.setItem(SHOW_KEY, "1");
      else localStorage.removeItem(SHOW_KEY);
    } catch {}
    const box = document.getElementById("present-mode");
    if (box) box.checked = on;
    const bar = document.getElementById("present-bar");
    if (bar) bar.hidden = !on;
  }
  document.addEventListener("DOMContentLoaded", () => {
    const box = document.getElementById("present-mode");
    if (!box) return;
    present(localStorage.getItem(SHOW_KEY) === "1");
    box.addEventListener("change", () => present(box.checked));
    document.getElementById("present-stop").addEventListener("click", () => present(false));
  });

  return { present, colorBlind, ICONS, icon, dress, openMenu, closeMenu, ask, grip, shift, lookButton, saved, longPress, make, whatIs, nameOf };
})();
window.Commun = Commun;

/** Verrou des réglages : les dernières demandes, la plus récente d'abord. */
window.kontrolLockLog = (list, log) => {
  const known = ["waiting", "none", "yes", "no", "stopped", "code", "wrong"];
  const lang = document.documentElement.lang;
  const when = (at) => new Date(at * 1000).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });
  const rows = (log ?? []).filter((a) => known.includes(a.answer)).map((a) => {
    const text = t(`lock.log.${a.answer}`) + (a.times > 1 ? ` (×${a.times})` : "");
    return el("li", {}, el("strong", { textContent: text }), el("span", { className: "detail", textContent: when(a.at) }));
  });
  list.replaceChildren(...(rows.length ? rows : [el("li", { className: "detail", textContent: t("lock.log_empty") })]));
};
