// Kontrol by Bounsia — l'accueil du téléphone : de gros raccourcis, au choix.
//
// Un raccourci ne refait rien lui-même : il appuie sur le vrai bouton de la
// carte (même Face ID, mêmes messages, mêmes règles), ou ouvre la carte dans
// son onglet. Un raccourci dont le module est éteint n'apparaît pas.
//
// En mode simple (réglé sur le PC), on ne peut pas modifier les raccourcis,
// et seuls ceux qui agissent tout de suite, ou qui ouvrent une carte de
// l'accueil, restent. Le choix est gardé sur ce téléphone seulement.

(() => {
  const STORE = "kontrol.shortcuts";
  // Avant le 24/12/2026, sous « kontrol.home », le même nom que la liaison à la
  // maison (maison.js) : l'un effaçait l'autre. Une liste s'y trouve : c'est la nôtre.
  try {
    const old = localStorage.getItem("kontrol.home");
    if (old?.startsWith("[")) {
      if (localStorage.getItem(STORE) === null) localStorage.setItem(STORE, old);
      localStorage.removeItem("kontrol.home");
    }
  } catch {}
  const MAX = 12;
  const DEFAULT = ["lock", "shutdown", "volume", "play", "games", "panic"];

  // press : le bouton sur lequel appuyer ; open : la carte à ouvrir ;
  // pair : deux boutons dans la même tuile (moins / plus).
  const CATALOG = {
    lock: { icon: "i-lock", press: '[data-power="lock"]' },
    sleep: { icon: "i-sleep", press: '[data-power="sleep"]' },
    shutdown: { icon: "i-power", press: '[data-power="shutdown"]', hold: true },
    restart: { icon: "i-restart", press: '[data-power="restart"]', hold: true },
    panic: { icon: "i-panic", press: "#panic", danger: true },
    play: { icon: "i-play", press: '[data-media="play_pause"]' },
    next: { icon: "i-next", press: '[data-media="next"]' },
    volume: { pair: ['[data-media="volume_down"]', '[data-media="volume_up"]'], icons: ["i-vol-down", "i-vol-up"] },
    mute: { icon: "i-mute", press: '[data-media="mute"]' },
    mic: { icon: "i-mic", press: "#mic-toggle" },
    games: { icon: "i-launch", open: "#launchers" },
    steam: { icon: "i-game", open: "#x-steam" },
    lights: { icon: "i-light", open: "#x-rgb" },
    timer: { icon: "i-timer", open: "#x-timer" },
    screen: { icon: "i-screen", open: "#screen" },
    files: { icon: "i-folder", open: "#files" },
    live: { icon: "i-live", open: "#x-stream" },
    health: { icon: "i-health", press: "#sante-open" },
    // La réponse s'affiche en grand, sur l'accueil comme sur le tableau.
    lag: { icon: "i-search", press: "#lag-ask", act: (from) => press(from, () => window.kontrolLagBig()) },
  };

  // Un bouton du PC, une macro ou un jeu précis : « launcher:3 », « steam:730 ».
  // Leur nom est retenu ici pour s'afficher avant la réponse du PC.
  const PIN_STORE = "kontrol.home.names";
  const KINDS = {
    launcher: { icon: "i-launch", run: (id) => callModule("launcher", "run", { id }), done: "launcher.done" },
    macros: { icon: "i-play", run: (id) => callModule("macros", "run", { id }), done: "macros.started" },
    steam: { icon: "i-game", run: (id) => callModule("steam", "launch", /^\d+$/.test(id) ? { appid: Number(id) } : { key: id }), done: "steam.launched" },
  };
  let names = {};
  try {
    const saved = JSON.parse(localStorage.getItem(PIN_STORE) || "{}");
    if (saved && typeof saved === "object") names = saved;
  } catch {}
  const live = {}; // ce que le PC propose en ce moment, par genre
  const split = (id) => {
    const at = String(id).indexOf(":");
    return at > 0 && Object.hasOwn(KINDS, id.slice(0, at)) ? [id.slice(0, at), id.slice(at + 1)] : null;
  };
  const known = (id) => typeof id === "string" && (Object.hasOwn(CATALOG, id) || split(id) !== null);
  const cat = (id) => CATALOG[id] ?? { icon: KINDS[split(id)[0]].icon, item: split(id) };

  const $ = (id) => document.getElementById(id);
  const main = document.querySelector("main");
  const section = $("home-tiles");
  const grid = $("home-grid");
  const addList = $("home-add-list");
  const editBtn = $("home-edit");
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  // Mode « tout petit » : l'accueil seul, six gros boutons au plus.
  const TINY_KEY = "kontrol.tiny";
  const tiny = () => document.body.classList.contains("tiny");
  function setTiny(on) {
    document.body.classList.toggle("tiny", on);
    $("tiny-mode").checked = on;
    if (on) {
      localStorage.setItem(TINY_KEY, "1");
      editing = false;
      window.kontrolTabsGo?.("home");
    } else localStorage.removeItem(TINY_KEY);
    render();
  }
  const simple = () => document.body.classList.contains("simple");

  let editing = false;
  let dragging = null;
  document.body.classList.toggle("tiny", localStorage.getItem(TINY_KEY) === "1");
  $("tiny-mode").checked = tiny();
  $("tiny-mode").addEventListener("change", (e) => setTiny(e.target.checked));
  $("tiny-exit").addEventListener("click", () => setTiny(false));

  // ---------- barre de favoris ----------
  // Jusqu'à 4 raccourcis toujours visibles en bas, sur tous les onglets.
  // Vide par défaut : la barre n'apparaît que si on choisit des favoris
  // (étoile sur un raccourci, en mode « Modifier »). Les raccourcis à
  // maintenir (éteindre, redémarrer) et le volume n'y vont pas.
  const FAV_STORE = "kontrol.favs";
  const FAV_MAX = 4;
  const favBar = $("fav-bar");
  const favOk = (id) => known(id) && !cat(id).hold && !cat(id).pair;
  function favs() {
    try {
      const saved = JSON.parse(localStorage.getItem(FAV_STORE) || "[]");
      if (Array.isArray(saved)) return [...new Set(saved.filter(favOk))].slice(0, FAV_MAX);
    } catch {}
    return [];
  }
  function toggleFav(id) {
    const list = favs();
    const next = list.includes(id) ? list.filter((k) => k !== id) : [...list, id];
    if (next.length > FAV_MAX) {
      toast(t("favs.full"), { error: true });
      return;
    }
    if (next.length) localStorage.setItem(FAV_STORE, JSON.stringify(next));
    else localStorage.removeItem(FAV_STORE);
    render();
  }
  function renderFavs() {
    const list = editing ? [] : favs().filter(available);
    setHidden(favBar, list.length === 0);
    document.body.classList.toggle("has-favs", list.length > 0);
    if (!list.length) return;
    const grip = document.createElement("button");
    grip.type = "button";
    grip.className = "fav-grip";
    grip.setAttribute("aria-label", t("favs.fold"));
    grip.addEventListener("click", () => foldFavs(!document.body.classList.contains("favs-folded")));
    favBar.replaceChildren(
      grip,
      ...list.map((id) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `fav-btn${cat(id).danger ? " danger" : ""}`;
        const span = document.createElement("span");
        span.textContent = label(id);
        b.append(names[id]?.icon ? Commun.icon(names[id].icon) : icon(cat(id).icon), span);
        b.addEventListener("click", () => run(id, undefined, b));
        return b;
      }),
    );
  }

  function chosen() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || "null");
      if (Array.isArray(saved)) return [...new Set(saved.filter(known))].slice(0, MAX);
    } catch {}
    return DEFAULT.slice();
  }
  function save(list) {
    localStorage.setItem(STORE, JSON.stringify([...new Set(list)].slice(0, MAX)));
    window.KontrolSucces?.hit("deco");
  }

  const usable = (sel) => {
    const el = document.querySelector(sel);
    return el && !el.closest("[hidden]") ? el : null;
  };

  /** Le raccourci peut-il servir maintenant (module allumé, mode permis) ? */
  function available(id) {
    const c = cat(id);
    if (c.item) {
      const [kind, key] = c.item;
      return modules.has(kind) && !simple() && (!live[kind] || live[kind].some((x) => String(x.id) === key));
    }
    if (c.pair) return c.pair.every(usable);
    const el = usable(c.press ?? c.open);
    if (!el) return false;
    // En mode simple, on n'ouvre que des cartes de l'accueil.
    if (c.open && simple()) return el.dataset.tab === "home";
    return true;
  }

  const label = (id) => (cat(id).item ? (names[id]?.label ?? "…") : t(`hometiles.s.${id}`));
  // Change « hidden » seulement s'il le faut : chaque changement réveille
  // l'observateur, qui redessinerait sans fin.
  const setHidden = (el, hidden) => {
    if (el.hidden !== hidden) el.hidden = hidden;
  };

  function icon(name) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("aria-hidden", "true");
    const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
    u.setAttribute("href", `#${name}`);
    s.append(u);
    return s;
  }

  function run(id, half, from) {
    const c = cat(id);
    if (c.item) {
      const [kind, key] = c.item;
      return press(from, async () => {
        const r = await KINDS[kind].run(key);
        // Battle.net ouvre seulement la page du jeu.
        toast(t(r?.store === "battlenet" ? "steam.opened" : KINDS[kind].done, { label: label(id), name: label(id) }));
      });
    }
    if (c.pair) return document.querySelector(c.pair[half])?.click();
    if (c.act) return c.act(from);
    if (c.press) return document.querySelector(c.press)?.click();
    const card = document.querySelector(c.open);
    if (!card) return;
    window.kontrolTabsGo?.(card.dataset.tab);
    card.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
    card.classList.remove("flash");
    void card.offsetWidth;
    card.classList.add("flash");
  }

  /** `after` : appelé quand la tuile ouvre une carte (le tableau se ferme). */
  function tile(id, after) {
    const c = cat(id);
    const name = label(id);
    let node;
    if (c.pair) {
      node = document.createElement("div");
      node.className = "home-tile pair";
      node.setAttribute("role", "group");
      node.setAttribute("aria-label", name);
      const row = document.createElement("div");
      row.className = "pair-row";
      c.pair.forEach((_, half) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pair-btn";
        b.setAttribute("aria-label", t(half ? "media.volume_up" : "media.volume_down"));
        b.append(icon(c.icons[half]));
        b.addEventListener("click", () => !editing && run(id, half));
        row.append(b);
      });
      const span = document.createElement("span");
      span.textContent = name;
      node.append(row, span);
    } else {
      node = document.createElement("button");
      node.type = "button";
      node.className = `home-tile${c.danger ? " danger" : ""}`;
      const span = document.createElement("span");
      span.textContent = name;
      const look = names[id];
      node.append(look?.icon ? Commun.icon(look.icon) : icon(c.icon), span);
      if (c.item) Commun.dress(node, look?.color);
      if (c.hold && !editing) {
        // Même règle que le vrai bouton : il faut maintenir.
        holdButton(node, () => document.querySelector(c.press)?.holdRun?.(), window.kontrolWantsHold);
      } else {
        node.addEventListener("click", () => {
          if (editing) return;
          if (c.open) after?.();
          run(id, undefined, node);
        });
      }
    }
    node.dataset.id = id;
    if (editing && favOk(id)) {
      const star = document.createElement("button");
      star.type = "button";
      const on = favs().includes(id);
      star.className = `home-fav${on ? " on" : ""}`;
      star.textContent = on ? "★" : "☆";
      star.setAttribute("aria-pressed", String(on));
      star.setAttribute("aria-label", t(on ? "favs.remove" : "favs.add", { name }));
      star.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleFav(id);
      });
      node.append(star);
    }
    if (editing) {
      const x = document.createElement("button");
      x.type = "button";
      x.className = "home-remove";
      x.setAttribute("aria-label", t("hometiles.remove", { name }));
      x.append(icon("i-close"));
      x.addEventListener("click", (e) => {
        e.stopPropagation();
        save(chosen().filter((k) => k !== id));
        render();
      });
      node.append(x);
      node.addEventListener("pointerdown", (e) => !e.target.closest(".home-fav") && startDrag(e));
    }
    return node;
  }

  function render() {
    if (dragging) return;
    renderFavs();
    const any = Object.keys(CATALOG).some(available);
    setHidden(section, !any);
    if (!any) {
      editing = false;
      return;
    }
    if (simple()) editing = false;
    section.classList.toggle("editing", editing);
    renderFavs();
    setHidden(editBtn, simple());
    editBtn.textContent = t(editing ? "hometiles.done" : "hometiles.edit");
    editBtn.setAttribute("aria-pressed", String(editing));

    let list = chosen().filter(available);
    if (tiny()) list = list.slice(0, 6);
    // Le mode panique à part, sous les autres : pas d'appui par erreur.
    const apart = !editing && list.includes("panic");
    grid.replaceChildren(...list.filter((id) => !apart || id !== "panic").map((id) => tile(id)));
    $("home-panic").replaceChildren(...(apart ? [tile("panic")] : []));
    setHidden($("home-panic"), !apart);
    renderNow();
    window.kontrolLastGames?.();
    setHidden($("home-empty"), list.length > 0 || editing);
    setHidden($("home-add"), !editing);
    setHidden($("home-hint"), !editing || list.length < 2);
    setHidden($("home-fav-hint"), !editing || list.length === 0);
    if (editing) {
      const mine = chosen();
      const items = Object.entries(live).flatMap(([kind, all]) => (modules.has(kind) ? all.slice(0, 12).map((x) => `${kind}:${x.id}`) : []));
      const rest = [...Object.keys(CATALOG), ...items].filter((id) => !mine.includes(id) && available(id));
      setHidden($("home-full"), mine.length < MAX);
      addList.replaceChildren(
        ...(mine.length < MAX ? rest : []).map((id) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "chip-btn";
          b.textContent = `+ ${label(id)}`;
          b.addEventListener("click", () => {
            save([...chosen(), id]);
            render();
          });
          return b;
        }),
      );
    }
  }

  // ---------- réorganiser au doigt ----------
  function startDrag(e) {
    if (!editing || e.target.closest(".home-remove")) return;
    const node = e.currentTarget;
    // Sans capture (rare), le glisser marche quand même tant que le doigt
    // reste sur la tuile : on ne laisse jamais l'accueil bloqué pour ça.
    try {
      node.setPointerCapture(e.pointerId);
    } catch {}
    dragging = { node, id: e.pointerId };
    node.classList.add("dragging");
    node.addEventListener("pointermove", moveDrag);
    node.addEventListener("pointerup", endDrag);
    node.addEventListener("pointercancel", endDrag);
  }
  function moveDrag(e) {
    if (!dragging) return;
    const over = [...grid.children].find((n) => {
      if (n === dragging.node) return false;
      const r = n.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (!over) return;
    const nodes = [...grid.children];
    const before = nodes.indexOf(dragging.node) > nodes.indexOf(over);
    grid.insertBefore(dragging.node, before ? over : over.nextSibling);
  }
  function endDrag() {
    if (!dragging) return;
    const { node } = dragging;
    node.classList.remove("dragging");
    node.removeEventListener("pointermove", moveDrag);
    node.removeEventListener("pointerup", endDrag);
    node.removeEventListener("pointercancel", endDrag);
    dragging = null;
    // L'ordre affiché devient l'ordre gardé (les raccourcis indisponibles
    // en ce moment gardent leur place à la fin).
    const shown = [...grid.children].map((n) => n.dataset.id);
    save([...shown, ...chosen().filter((id) => !shown.includes(id))]);
    render();
  }

  window.kontrolTiles = {
    tile,
    label,
    available: (id) => known(id) && available(id),
    all: () => [...Object.keys(CATALOG), ...Object.entries(live).flatMap(([kind, list]) => (modules.has(kind) ? list.slice(0, 12).map((x) => `${kind}:${x.id}`) : []))],
  };
  window.kontrolNameOf = (id) => names[id]?.label;
  /** Le PC vient de donner ses boutons, macros ou jeux. */
  window.kontrolPinnable = (kind, list) => {
    const before = JSON.stringify(live[kind]);
    live[kind] = list.map(({ id, label: l, icon: i, color }) => ({ id, label: l, icon: i, color }));
    if (JSON.stringify(live[kind]) === before) return;
    for (const x of live[kind]) names[`${kind}:${x.id}`] = { label: x.label, icon: x.icon, color: x.color };
    // Seuls les noms des raccourcis choisis restent sur ce téléphone.
    const kept = [...chosen(), ...favs()];
    const mine = Object.fromEntries(Object.entries(names).filter(([id]) => kept.includes(id)));
    localStorage.setItem(PIN_STORE, JSON.stringify(mine));
    render();
    window.kontrolToday?.();
  };
  window.kontrolHomePin = (id) => {
    if (chosen().includes(id)) return toast(t("hometiles.already"));
    if (chosen().length >= MAX) return toast(t("hometiles.full"), { error: true });
    save([...chosen(), id]);
    localStorage.setItem(PIN_STORE, JSON.stringify({ ...JSON.parse(localStorage.getItem(PIN_STORE) || "{}"), [id]: names[id] }));
    render();
    toast(t("hometiles.pinned", { name: label(id) }));
  };
  window.kontrolHomeEdit = () => {
    if (simple()) return;
    window.kontrolTabsGo?.("home");
    editing = true;
    render();
    section.scrollIntoView({ block: "start" });
  };

  // Ce qui est en cours, en premier (encours.js).
  const renderNow = () => window.kontrolNow?.(editing || simple());
  setInterval(() => document.visibilityState === "visible" && !dragging && !section.hidden && renderNow(), 1000);

  // La barre de favoris se replie en la glissant vers le bas.
  const FOLD = "kontrol.favs.folded";
  const foldFavs = (on) => {
    document.body.classList.toggle("favs-folded", on);
    if (on) localStorage.setItem(FOLD, "1");
    else localStorage.removeItem(FOLD);
  };
  foldFavs(localStorage.getItem(FOLD) === "1");
  let favFrom = null;
  favBar.addEventListener("touchstart", (e) => (favFrom = e.touches[0].clientY), { passive: true });
  favBar.addEventListener("touchend", (e) => {
    const dy = e.changedTouches[0].clientY - (favFrom ?? 0);
    favFrom = null;
    if (Math.abs(dy) > 25) foldFavs(dy > 0);
  }, { passive: true });

  editBtn.addEventListener("click", () => {
    editing = !editing && !simple();
    render();
  });

  window.kontrolHomeRender = render;
  new MutationObserver(() => {
    if (typeof strings === "object" && Object.keys(strings).length) render();
  }).observe(main, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
})();
