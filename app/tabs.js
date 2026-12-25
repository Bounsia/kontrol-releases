// Kontrol by Bounsia — les onglets du téléphone, le menu sur le côté et le
// point de connexion.
//
// Chaque carte de la page porte data-tab : l'onglet où elle vit. Ce fichier
// ne touche jamais à « hidden » des cartes (c'est app.js qui cache une carte
// dont le module est éteint) : il dit seulement à la page quel onglet
// montrer (body[data-tab]), et un onglet sans aucune carte visible
// disparaît tout seul. Quand l'appli se verrouille, toutes les cartes sont
// cachées : la barre d'onglets et le menu s'en vont avec elles.
//
// Rien n'est envoyé au PC : seul l'onglet ouvert est retenu sur ce
// téléphone, pour la prochaine ouverture.

(() => {
  const TABS = ["home", "control", "audio", "files", "stream", "succes", "settings"];
  const ICONS = { home: "i-home", control: "i-sliders", audio: "i-note", files: "i-folder", stream: "i-live", succes: "i-star", settings: "i-gear" };
  const STORE = "kontrol.tab";
  const SLOW_MS = 2000;
  const EDGE_PX = 24;
  const SWIPE_PX = 60;
  const OFFLINE_GUIDE = "codex.g.offline.title";

  const $ = (id) => document.getElementById(id);
  const main = document.querySelector("main");
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;

  let current = localStorage.getItem(STORE);
  if (!TABS.includes(current)) current = "home";
  let shown = [];

  // ---------- quels onglets ont quelque chose à montrer ----------
  function availableTabs() {
    const has = new Set();
    for (const card of main.querySelectorAll(":scope > [data-tab]")) {
      if (card.id !== "about" && !card.hidden && !card.classList.contains("pc-off")) has.add(card.dataset.tab);
    }
    // Les Réglages ont toujours « À propos », dès que l'appli est ouverte.
    if (has.size) has.add("settings");
    // Mode simple (réglé sur le PC) : l'accueil et les réglages, rien d'autre.
    const simple = document.body.classList.contains("simple");
    return tabOrder().filter((id) => has.has(id) && (!simple || id === "home" || id === "settings"));
  }

  function tabButton(id, cls) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.dataset.go = id;
    b.innerHTML = `<svg aria-hidden="true"><use href="#${ICONS[id]}"/></svg><span></span>`;
    b.querySelector("span").textContent = t(`tabs.${id}`);
    b.addEventListener("click", () => {
      go(id);
      closeMenu();
    });
    return b;
  }

  function build() {
    const bar = $("tabbar");
    const list = $("drawer-tabs");
    // Cinq onglets au plus en bas ; Succès et Réglages restent dans le menu.
    const low = shown.length > 5 ? shown.filter((id) => id !== "succes" && id !== "settings").slice(0, 5) : shown;
    bar.replaceChildren(...low.map((id) => tabButton(id, "tabbar-btn")));
    list.replaceChildren(
      // Le menu garde ce qui n'est pas déjà en bas.
      ...shown.filter((id) => !low.includes(id)).map((id) => {
        const li = document.createElement("li");
        li.append(tabButton(id, "drawer-item"));
        return li;
      }),
    );
    mark();
  }

  function mark() {
    for (const b of document.querySelectorAll("[data-go]")) {
      const on = b.dataset.go === current;
      b.classList.toggle("on", on);
      if (on) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    $("tab-title").textContent = shown.length ? t(`tabs.${current}`) : t("app.tagline");
  }

  /** Recalcule les onglets quand une carte apparaît ou disparaît. */
  function refresh() {
    const next = availableTabs();
    const same = next.length === shown.length && next.every((id, i) => id === shown[i]);
    if (!next.length) {
      if (shown.length) {
        shown = [];
        document.body.removeAttribute("data-tab");
        document.body.classList.remove("has-tabs");
        $("tabbar").hidden = true;
        $("about").hidden = true;
        closeMenu();
        mark();
      }
      return;
    }
    if (!next.includes(current)) current = next[0];
    if (!same) {
      shown = next;
      build();
    }
    document.body.dataset.tab = current;
    document.body.classList.add("has-tabs");
    $("tabbar").hidden = false;
    $("about").hidden = false;
    mark();
  }

  function go(id) {
    if (!shown.includes(id)) return;
    const changed = id !== current;
    current = id;
    localStorage.setItem(STORE, id);
    document.body.dataset.tab = id;
    mark();
    if (!changed) {
      // Déjà sur cet onglet : retour en haut, comme dans les applis de l'iPhone.
      window.scrollTo({ top: 0, behavior: reduced() ? "instant" : "smooth" });
      return;
    }
    if (typeof refreshVisible === "function") setTimeout(refreshVisible, 0);
    // Reprise : chaque onglet rouvre là où on s'était arrêté.
    window.scrollTo({ top: Number(sessionStorage.getItem(`kontrol.scroll.${id}`)) || 0, behavior: "instant" });
    if (reduced()) return;
    main.classList.remove("tab-enter");
    void main.offsetWidth; // relance l'animation même sur deux appuis rapides
    main.classList.add("tab-enter");
  }
  main.addEventListener("animationend", () => main.classList.remove("tab-enter"));

  // ---------- le menu sur le côté ----------
  const drawer = $("drawer");
  const back = $("drawer-back");
  const opener = $("menu-open");

  function openMenu() {
    if (!shown.length || document.body.classList.contains("codex-open") || document.body.classList.contains("live-open")) return;
    drawer.classList.add("open");
    back.classList.add("open");
    drawer.inert = false;
    opener.setAttribute("aria-expanded", "true");
    (drawer.querySelector(".on") ?? drawer.querySelector("button"))?.focus({ preventScroll: true });
  }
  function closeMenu() {
    if (!drawer.classList.contains("open")) return;
    drawer.classList.remove("open");
    back.classList.remove("open");
    drawer.inert = true;
    opener.setAttribute("aria-expanded", "false");
  }
  drawer.inert = true;
  opener.addEventListener("click", () => (drawer.classList.contains("open") ? closeMenu() : openMenu()));
  back.addEventListener("click", closeMenu);
  $("drawer-codex").addEventListener("click", () => {
    closeMenu();
    openCodex();
  });
  $("about-codex").addEventListener("click", () => openCodex());
  // Épingler : chaque carte vit dans l'onglet de son thème (data-cat) ;
  // l'engrenage peut l'épingler à l'accueil. Jamais réglé : les cartes qui
  // étaient déjà sur l'accueil. Gardé sur ce téléphone seulement.
  const PINS_KEY = "kontrol.pins";
  const DEFAULT_PINS = ["status", "launchers", "shortcuts", "league", "x-steam", "x-notes"];
  const readPins = () => {
    try {
      const list = JSON.parse(localStorage.getItem(PINS_KEY));
      return Array.isArray(list) ? list.filter((id) => typeof id === "string") : DEFAULT_PINS;
    } catch {
      return DEFAULT_PINS;
    }
  };
  function placePins() {
    const pins = new Set(readPins());
    for (const card of main.querySelectorAll(":scope > section[data-cat]")) {
      const tab = pins.has(card.id) ? "home" : card.dataset.cat;
      if (card.dataset.tab !== tab) card.dataset.tab = tab;
    }
    // Défini plus bas : au premier rangement, les onglets ne sont pas encore dessinés.
    window.kontrolTabsRefresh?.();
  }
  placePins();

  // L'ordre des cartes, choisi avec l'engrenage (gardé sur ce téléphone).
  const ORDER_KEY = "kontrol.order";
  const movable = (card) => card.matches("main > section[data-tab]:not(#about)");
  try {
    const order = JSON.parse(localStorage.getItem(ORDER_KEY) || "[]");
    if (Array.isArray(order)) Gear.applyOrder(main, order.filter((id) => typeof id === "string"));
  } catch {
    // Liste abîmée : l'ordre de base.
  }

  // Rangement choisi sur le PC (« Envoyer au téléphone ») : les cartes
  // épinglées, leur ordre, celles cachées et l'ordre des onglets. Appliqué
  // une fois par envoi ; « Suivre le PC » (éteint au départ) l'applique
  // toujours et bloque le déplacement des cartes ici. Les réglages et
  // « À propos » ne sont jamais cachés.
  const LAYOUT_REV = "kontrol.layout.rev";
  const LAYOUT_LAST = "kontrol.layout.last";
  const FOLLOW_KEY = "kontrol.layout.follow";
  const OFF_KEY = "kontrol.cardsoff";
  const TABS_KEY = "kontrol.tabsorder";
  const KEEP = new Set(["about", "settings-copy", "alerts"]);
  const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 64) : []);
  const readList = (key) => {
    try {
      return strList(JSON.parse(localStorage.getItem(key)));
    } catch {
      return [];
    }
  };
  function tabOrder() {
    const pref = readList(TABS_KEY).filter((id) => TABS.includes(id));
    return [...pref, ...TABS.filter((id) => !pref.includes(id))];
  }
  function placeOff() {
    const off = new Set(readList(OFF_KEY));
    for (const card of main.querySelectorAll(":scope > section[id]")) card.classList.toggle("pc-off", off.has(card.id) && !KEEP.has(card.id));
  }
  placeOff();
  function countOff() {
    const n = readList(OFF_KEY).filter((id) => !KEEP.has(id) && $(id)).length;
    $("cards-back").hidden = !n;
    $("cards-back").textContent = t("settings.cards_back", { n });
  }
  const following = () => localStorage.getItem(FOLLOW_KEY) === "1";
  window.kontrolLayout = {
    following,
    countOff,
    canMove: (card) => !following() && movable(card),
    order: () => [...main.children].filter(movable).map((card) => card.id),
    setOrder(ids) {
      Gear.applyOrder(main, ids);
      localStorage.setItem(ORDER_KEY, JSON.stringify(ids.slice(0, 64)));
    },
    canHide: (id) => !following() && !KEEP.has(id) && id !== "home-tiles",
    hide(id, off) {
      const list = readList(OFF_KEY).filter((x) => x !== id);
      localStorage.setItem(OFF_KEY, JSON.stringify(off ? [...list, id] : list));
      placeOff();
      countOff();
      window.kontrolTabsRefresh?.();
    },
    /** Le rangement envoyé par le PC : appliqué s'il est nouveau (ou `force`). */
    receive(layout, force = false) {
      if (!layout || typeof layout !== "object" || !Number.isInteger(layout.rev)) return false;
      localStorage.setItem(LAYOUT_LAST, JSON.stringify(layout));
      if (!force && String(layout.rev) === localStorage.getItem(LAYOUT_REV)) return false;
      // Un rangement d'avant « Santé du PC » garde les noms de ses deux cartes.
      const { moved } = window.kontrolSante;
      const order = moved(strList(layout.order));
      localStorage.setItem(PINS_KEY, JSON.stringify(moved(strList(layout.pins))));
      localStorage.setItem(ORDER_KEY, JSON.stringify(order));
      localStorage.setItem(OFF_KEY, JSON.stringify(moved(strList(layout.hidden), true)));
      localStorage.setItem(TABS_KEY, JSON.stringify(strList(layout.tabs)));
      localStorage.setItem(LAYOUT_REV, String(layout.rev));
      Gear.applyOrder(main, order);
      placeOff();
      placePins();
      return true;
    },
  };
  $("cards-back").addEventListener("click", () => {
    localStorage.removeItem(OFF_KEY);
    placeOff();
    countOff();
    window.kontrolTabsRefresh?.();
  });
  const follow = $("layout-follow");
  follow.checked = following();
  follow.addEventListener("change", () => {
    if (!follow.checked) return localStorage.removeItem(FOLLOW_KEY);
    localStorage.setItem(FOLLOW_KEY, "1");
    if (Gear.open) Gear.close();
    let last = null;
    try {
      last = JSON.parse(localStorage.getItem(LAYOUT_LAST));
    } catch {}
    if (window.kontrolLayout.receive(last, true)) toast(t("layout.received"));
    else toast(t("layout.none_yet"));
  });

  // Engrenage : choix gardés sur ce téléphone.
  const PARTS_KEY = "kontrol.parts";
  $("gear-open").hidden = false;
  Gear.init($("gear-open"), {
    load: () => JSON.parse(localStorage.getItem(PARTS_KEY) || "[]"),
    save: (list) => (list.length ? localStorage.setItem(PARTS_KEY, JSON.stringify(list)) : localStorage.removeItem(PARTS_KEY)),
    pins: {
      label: "gear.pin_home",
      can: (card) => !following() && card.matches("main > section[data-cat]"),
      load: readPins,
      save: (list) => {
        localStorage.setItem(PINS_KEY, JSON.stringify(list.slice(0, 64)));
        placePins();
      },
    },
    order: {
      can: (card) => !following() && movable(card),
      save: (list) => localStorage.setItem(ORDER_KEY, JSON.stringify(list.slice(0, 64))),
    },
  });
  const schemePick = $("scheme-pick");
  schemePick.value = window.kontrolScheme?.get() ?? "auto";
  schemePick.addEventListener("change", () => window.kontrolScheme?.set(schemePick.value));
  const eco = $("eco-mode");
  eco.checked = window.kontrolEco?.get() ?? false;
  eco.addEventListener("change", () => window.kontrolEco?.set(eco.checked));
  // Actions gardées si le PC ne répond pas (éteint par défaut).
  const pendingOn = $("pending-on");
  pendingOn.checked = localStorage.getItem("kontrol.pending.on") === "1";
  pendingOn.addEventListener("change", () => {
    if (pendingOn.checked) localStorage.setItem("kontrol.pending.on", "1");
    else {
      // Ce qui attend déjà reste dans la liste : on l'y retire soi-même.
      localStorage.removeItem("kontrol.pending.on");
    }
  });
  $("pending-cancel").addEventListener("click", () => {
    localStorage.removeItem("kontrol.pending");
    saveQuickNotes([]);
    window.kontrolShowPending?.();
    toast(t("pending.cancelled"));
  });
  // Note rapide sur l'écran verrouillé (éteinte par défaut).
  const qnOn = $("quicknote-on");
  qnOn.checked = localStorage.getItem("kontrol.quicknote.on") === "1";
  qnOn.addEventListener("change", () => {
    if (qnOn.checked) localStorage.setItem("kontrol.quicknote.on", "1");
    else localStorage.removeItem("kontrol.quicknote.on");
  });
  // Mode une main : le contenu descend vers le pouce.
  const oneHand = $("one-hand");
  const setOneHand = (on) => document.body.classList.toggle("one-hand", on);
  oneHand.checked = localStorage.getItem("kontrol.onehand") === "1";
  setOneHand(oneHand.checked);
  oneHand.addEventListener("change", () => {
    setOneHand(oneHand.checked);
    if (oneHand.checked) localStorage.setItem("kontrol.onehand", "1");
    else localStorage.removeItem("kontrol.onehand");
  });
  // Position de lecture de l'onglet ouvert (gardée le temps de la session).
  let scrollTimer = null;
  window.addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => current && sessionStorage.setItem(`kontrol.scroll.${current}`, String(Math.round(window.scrollY))), 200);
  }, { passive: true });

  // Appui long sur une carte : aide du Codex ou personnalisation (engrenage).
  const press = $("press-menu");
  let pressTimer = null;
  let pressed = null;
  const cancelPress = () => clearTimeout(pressTimer);
  // (le geste est dans soulever.js : relâché sans bouger, il ouvre ce menu).
  window.kontrolCardMenu = (section) => {
    pressed = section.id === "status" ? "system-status" : (section.dataset.module ?? null);
    $("press-title").textContent = pressed ? t(`module.${pressed.replaceAll("-", "_")}.name`) : (section.querySelector("h2, summary")?.textContent.trim() ?? "");
    $("press-what").hidden = true;
    $("press-help").hidden = !pressed;
    $("press-gear").hidden = $("gear-open").hidden || document.body.classList.contains("simple");
    if (!press.open) press.showModal(); // Échap la ferme, la page derrière ne se lit plus
  };
  for (const ev of ["pointerup", "pointercancel", "pointermove", "scroll"]) main.addEventListener(ev, (e) => {
    if (ev !== "pointermove" || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) cancelPress();
  }, { passive: true });
  main.addEventListener("contextmenu", (e) => {
    if (press.open) e.preventDefault();
  });
  // Appui long sur un bouton : « C'est quoi ? ». Les boutons qui ont déjà leur
  // appui long (menu, maintenir) gardent le leur, et le bouton ne part pas.
  let swallow = null;
  main.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    const section = b?.closest("section[data-tab]");
    if (e.pointerType === "mouse" || !section || section.id === "home-tiles" || b.dataset.press || b.holdRun || press.open || document.body.matches(".gear-on")) return;
    cancelPress();
    pressTimer = setTimeout(() => {
      pressed = (b.closest("[data-module]") ?? section).dataset.module ?? (section.id === "status" ? "system-status" : null);
      const about = Commun.whatIs(b, pressed);
      if (!about) return;
      swallow = b;
      haptic();
      $("press-title").textContent = Commun.nameOf(b);
      $("press-what").textContent = about;
      $("press-what").hidden = false;
      $("press-help").hidden = !pressed;
      $("press-gear").hidden = true;
      $("press-move").hidden = true;
      press.showModal();
    }, 650);
  });
  document.addEventListener("click", (e) => {
    if (!swallow) return;
    const same = swallow.contains(e.target);
    swallow = null;
    if (!same) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  const closePress = () => {
    $("press-what").hidden = true;
    $("press-help").hidden = false;
    if (press.open) press.close();
    pressed = null;
  };
  $("press-help").addEventListener("click", () => {
    const id = pressed;
    closePress();
    if (id && typeof openCodex === "function") openCodex(`module.${id.replaceAll("-", "_")}.name`);
  });
  $("press-gear").addEventListener("click", () => {
    closePress();
    if (!Gear.open) $("gear-open").click();
  });
  $("press-close").addEventListener("click", closePress);
  press.addEventListener("click", (e) => {
    if (e.target === press) closePress();
  });

  const quiet = $("confirm-toasts");
  quiet.checked = localStorage.getItem("kontrol.quiet") !== "1";
  quiet.addEventListener("change", () => {
    if (quiet.checked) localStorage.removeItem("kontrol.quiet");
    else localStorage.setItem("kontrol.quiet", "1");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });

  // Glisser depuis le bord gauche ouvre le menu ; vers la gauche le ferme.
  let touch = null;
  document.addEventListener(
    "touchstart",
    (e) => {
      const p = e.touches[0];
      const open = drawer.classList.contains("open");
      touch = e.touches.length === 1 && (open || p.clientX <= EDGE_PX) ? { x: p.clientX, y: p.clientY, open } : null;
    },
    { passive: true },
  );
  document.addEventListener(
    "touchmove",
    (e) => {
      if (!touch) return;
      const p = e.touches[0];
      const dx = p.clientX - touch.x;
      const dy = Math.abs(p.clientY - touch.y);
      if (dy > Math.abs(dx)) {
        touch = null; // l'utilisateur fait défiler la page
        return;
      }
      if (!touch.open && dx > SWIPE_PX) {
        touch = null;
        openMenu();
      } else if (touch.open && dx < -SWIPE_PX) {
        touch = null;
        closeMenu();
      }
    },
    { passive: true },
  );
  document.addEventListener("touchend", () => (touch = null), { passive: true });

  // ---------- le point de connexion ----------
  const dot = $("link-dot");
  let linkState = "idle";
  let told = false;
  let lastMs = 0;
  let downWhy = "tailscale";
  const DOWN_GUIDES = { nonet: OFFLINE_GUIDE, tailscale: OFFLINE_GUIDE, pcoff: "codex.g.pc_off.title" };

  /** app.js l'appelle après chaque demande au PC : sa durée, ou null s'il n'a pas répondu. */
  const linkText = () => (linkState === "down" ? t(`link.down_${downWhy}`) : t(`link.${linkState}`, { ms: Math.round(lastMs) }));
  window.kontrolLink = (ms, why) => {
    lastMs = ms ?? 0;
    const next = ms == null ? "down" : ms > SLOW_MS ? "slow" : "ok";
    const changedWhy = next === "down" && why && why !== downWhy;
    if (next === "down" && why) downWhy = why;
    if (next === linkState && !changedWhy) return;
    linkState = next;
    dot.dataset.state = next;
    // La première fois, le point dit ce qu'il veut dire.
    if (next === "ok" && !told) {
      told = true;
      const word = $("link-word");
      word.textContent = t("link.word");
      word.hidden = false;
      setTimeout(() => (word.hidden = true), 4000);
    }
    dot.setAttribute("aria-label", linkText());
  };
  dot.addEventListener("click", () => {
    const text = linkText();
    if (linkState === "down") {
      toast(text, { error: true, duration: 10000, action: { label: t("link.help"), run: () => openCodex(DOWN_GUIDES[downWhy] ?? OFFLINE_GUIDE) } });
    } else if (linkState === "idle") {
      toast(text);
    } else {
      window.kontrolVia(linkState === "slow" ? text : t("link.time", { ms: Math.max(1, Math.round(lastMs)) })).then((line) => toast(line, { duration: 6000 }));
    }
  });

  // ---------- démarrage ----------
  function start() {
    dot.hidden = false;
    dot.setAttribute("aria-label", t("link.idle"));
    $("about-version").textContent = t("tabs.about_text", { v: typeof PAGE_VERSION === "string" ? PAGE_VERSION : "" });
    for (const b of document.querySelectorAll("[data-go] span")) b.textContent = t(`tabs.${b.parentElement.dataset.go}`);
    refresh();
  }
  // L'observateur regroupe déjà les changements d'une même passe : un seul
  // recalcul, et nos propres changements (« À propos ») n'en relancent pas un
  // autre, puisque le résultat est le même.
  new MutationObserver(() => {
    if (started) refresh();
  }).observe(main, { subtree: true, attributes: true, attributeFilter: ["hidden"] });

  // app.js lance l'appel une fois ses textes chargés ; s'ils le sont déjà
  // (fichier chargé en retard), on démarre tout de suite.
  let started = false;
  window.kontrolRelabel = () => {
    for (const b of document.querySelectorAll("[data-go] span")) b.textContent = t(`tabs.${b.parentElement.dataset.go}`);
    $("about-version").textContent = t("tabs.about_text", { v: typeof PAGE_VERSION === "string" ? PAGE_VERSION : "" });
    mark();
  };
  window.kontrolTabsGo = go;
  window.kontrolTabsRefresh = () => started && refresh();
  window.kontrolTabsStart = () => {
    if (started) return;
    started = true;
    start();
  };
  if (typeof strings === "object" && strings && Object.keys(strings).length) window.kontrolTabsStart();

  // Écran blanc (vu le 10/12) : l'appli s'est ouverte pendant que le PC
  // était injoignable (installation, redémarrage) et n'a pas pu charger ses
  // textes. Au retour au premier plan, on recharge — une fois par minute au
  // plus, pour ne jamais boucler si le PC est toujours éteint.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || started) return;
    const last = Number(sessionStorage.getItem("kontrol.revive") || 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem("kontrol.revive", String(Date.now()));
    location.reload();
  });
})();
