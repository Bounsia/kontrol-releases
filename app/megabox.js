// Méga Box : affichage du chat, le même fichier sur le PC et le téléphone.
// Chaque page donne sa façon de lire (`read`) et ses éléments ; ce fichier
// ajoute les messages, garde la liste courte et colle en bas si on y est.
// Éléments facultatifs de la vue : `bottom` (bouton « revenir en bas »),
// `pin` (message épinglé), `size` (boutons A− / A+).

const MegaBoxView = (() => {
  const LOGOS = {
    twitch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.3 2 3 5.4v13.8h4.6V22h2.6l2.8-2.8h3.8L22 14V2zm15.9 11.2-2.9 2.9h-4.6l-2.6 2.5v-2.5H6.3V3.7h13.9zM17 6.6h-1.7v5H17zm-4.6 0h-1.7v5h1.7z"/></svg>',
    kick: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h5v5h2V6h2V4h2V3h5v6h-2v2h-2v2h2v2h2v6h-5v-1h-2v-2h-2v-2H9v5H4z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 7.5v9l7-4.5z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h3a4 4 0 0 0 4 4v3a7 7 0 0 1-4-1.3V15a6 6 0 1 1-6-6v3.2A2.8 2.8 0 1 0 14 15z"/></svg>',
  };
  const NAMES = { twitch: "Twitch", kick: "Kick", youtube: "YouTube", tiktok: "TikTok" };
  const EMOTE = (id, platform) =>
    platform === "kick" ? `https://files.kick.com/emotes/${encodeURIComponent(id)}/fullsize` : `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(id)}/default/dark/1.0`;
  const KEEP = 200;
  const SIZES = [0.8, 0.9, 1, 1.15, 1.3];
  const SIZE_KEY = "kontrol.mb.size";
  const PIN_KEY = "kontrol.mb.pin";
  let last = 0;
  let timer = null;
  let busy = false;
  let words = [];
  let wordsRev = null; // la version des mots masqués : change, tout se relit

  // Le texte, avec les emotes Twitch en image (positions en caractères).
  function body(m) {
    const span = document.createElement("span");
    span.className = "mb-text";
    const chars = Array.from(m.text ?? "");
    let at = 0;
    for (const [id, from, to] of m.emotes ?? []) {
      if (from < at || to >= chars.length || !/^[A-Za-z0-9_]+$/.test(String(id))) continue;
      span.append(chars.slice(at, from).join(""));
      const img = document.createElement("img");
      img.className = "mb-emote";
      img.src = EMOTE(id, m.platform);
      img.alt = chars.slice(from, to + 1).join("");
      img.title = img.alt;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      span.append(img);
      at = to + 1;
    }
    span.append(chars.slice(at).join(""));
    return span;
  }

  function mentioned(text) {
    const low = (text ?? "").toLowerCase();
    return words.some((w) => w && low.includes(w));
  }

  function row(m) {
    const li = document.createElement("li");
    li.className = "mb-msg" + (m.action ? " mb-action" : "") + (m.kind ? ` mb-event mb-event-${m.kind}` : "");
    if (!m.kind && mentioned(m.text)) li.classList.add("mb-mention");
    const logo = document.createElement("span");
    logo.className = `mb-logo mb-${m.platform}`;
    logo.innerHTML = LOGOS[m.platform] ?? "";
    logo.setAttribute("role", "img");
    logo.setAttribute("aria-label", NAMES[m.platform] ?? m.platform);
    li.append(logo);
    // Une étoile en plus de la couleur : un de tes mots, ou ton pseudo.
    if (li.classList.contains("mb-mention")) {
      const star = document.createElement("span");
      star.className = "mb-star";
      star.textContent = "★";
      star.setAttribute("role", "img");
      star.setAttribute("aria-label", t("megabox.mention"));
      li.append(star);
    }
    if (m.kind) {
      const what = document.createElement("strong");
      what.className = "mb-event-text";
      what.textContent = t(`megabox.event.${m.kind}`, { user: m.user, n: m.info ?? 1, to: m.extra ?? "" });
      li.append(what);
      if (m.text) li.append(document.createElement("br"), body(m));
      li.dataset.platform = m.platform;
      return li;
    }
    for (const b of m.badges ?? []) {
      const badge = document.createElement("span");
      badge.className = `mb-badge mb-badge-${b}`;
      badge.textContent = t(`megabox.badge.${b}`);
      li.append(badge);
    }
    const user = document.createElement("strong");
    user.className = "mb-user";
    user.textContent = m.user;
    if (m.color) user.style.color = m.color;
    li.append(user, document.createTextNode(m.action ? " " : " : "), body(m));
    li.dataset.user = m.user;
    li.dataset.id = String(m.id);
    li.dataset.platform = m.platform;
    li.dataset.text = m.text ?? "";
    return li;
  }

  // ---------- abonnements, dons et raids en grand, au-dessus du chat ----------
  // Une icône et un mot dans chaque carte : la couleur ne suffit jamais.
  const TYPES = { sub: "sub", gift: "sub", gifts: "sub", member: "sub", superchat: "don", tiktok_gift: "don", bits: "don", raid: "raid" };
  // À partir de combien la carte grandit, puis grandit encore : réglé sur le PC, ces valeurs-ci d'origine.
  const STEPS = { sub: [6, 12], member: [6, 12], gift: [5, 20], gifts: [5, 20], superchat: [5, 20], bits: [100, 1000], tiktok_gift: [10, 100], raid: [20, 100] };
  const STEP_OF = { member: "sub", gifts: "gift" };
  let steps = STEPS;
  const BIG_KEY = "kontrol.mb.big";
  const BIG_CHOICES = [0, 15, 30, 60, 120];
  const MAX_CARDS = 3;
  const bigSecs = () => {
    const n = Number(localStorage.getItem(BIG_KEY) ?? 60);
    return BIG_CHOICES.includes(n) ? n : 60;
  };

  /** « 20,00 € », « $5.00 », « ¥1,000 » → le nombre. */
  function amount(m) {
    if (m.kind !== "superchat") return m.info ?? 1;
    const raw = String(m.extra ?? "").replace(/[^\d.,]/g, "").replace(/[.,](?=\d{3}(\D|$))/g, "");
    return parseFloat(raw.replace(",", ".")) || 1;
  }

  function big(view, m) {
    const type = TYPES[m.kind];
    const secs = bigSecs();
    if (!type || !secs) return;
    view.cards ??= [];
    if (!view.top) {
      view.top = document.createElement("div");
      view.top.className = "mb-top";
      view.list.parentElement.before(view.top);
    }
    // Plusieurs cadeaux d'affilée de la même personne : une seule carte.
    const same = view.cards.find((c) => c.m.user === m.user && c.m.platform === m.platform && ((/^gifts?$/.test(c.m.kind) && /^gifts?$/.test(m.kind)) || (m.kind === "tiktok_gift" && c.m.kind === m.kind && c.m.extra === m.extra) || (m.kind === "bits" && c.m.kind === "bits")));
    if (same) {
      // Twitch annonce le lot, puis chaque cadeau : le lot compte déjà tout.
      if (m.kind === "gift") {
        same.seen++;
        if (same.lot >= same.seen) return;
        same.m = { ...same.m, kind: "gifts", info: Math.max(same.seen, 2) };
      } else {
        const n = (same.m.kind === "gift" ? 1 : same.m.info ?? 1) + (m.info ?? 1);
        if (m.kind === "gifts") same.lot += m.info ?? 1;
        same.m = { ...m, info: n };
      }
    }
    const card = same ?? { m, seen: m.kind === "gift" ? 1 : 0, lot: m.kind === "gifts" ? m.info ?? 1 : 0 };
    if (!same) {
      card.node = document.createElement("button");
      card.node.type = "button";
      card.node.title = t("megabox.big.close");
      card.close = () => {
        clearTimeout(card.timer);
        card.node.remove();
        view.cards = view.cards.filter((c) => c !== card);
      };
      card.node.addEventListener("click", card.close);
      view.cards.push(card);
      view.top.append(card.node);
    }
    const [mid, high] = steps[STEP_OF[card.m.kind] ?? card.m.kind] ?? STEPS[card.m.kind];
    const n = amount(card.m);
    card.size = n >= high ? 3 : n >= mid ? 2 : 1;
    card.node.className = `mb-card mb-card-${type}`;
    card.node.dataset.type = type;
    card.node.dataset.size = String(card.size);
    const logo = document.createElement("span");
    logo.className = `mb-logo mb-${card.m.platform}`;
    logo.innerHTML = LOGOS[card.m.platform] ?? "";
    logo.setAttribute("role", "img");
    logo.setAttribute("aria-label", NAMES[card.m.platform] ?? card.m.platform);
    const what = document.createElement("strong");
    what.textContent = t(`megabox.event.${card.m.kind}`, { user: card.m.user, n: card.m.info ?? 1, to: card.m.extra ?? "" });
    card.node.replaceChildren(logo, what);
    if (card.m.text) {
      const said = document.createElement("span");
      said.className = "mb-card-said";
      said.textContent = card.m.text;
      card.node.append(said);
    }
    clearTimeout(card.timer);
    card.timer = setTimeout(card.close, secs * 1000);
    // Trop d'un coup : la plus petite, puis la plus vieille, laisse sa place.
    while (view.cards.length > MAX_CARDS) [...view.cards].sort((a, b) => a.size - b.size)[0].close();
  }

  /** Le réglage « événements en grand », pour les menus et les listes. */
  const bigSetting = {
    choices: BIG_CHOICES,
    get: bigSecs,
    label: (n) => (n ? t("megabox.big.secs", { n }) : t("megabox.big.never")),
    set: (n) => localStorage.setItem(BIG_KEY, String(n)),
  };

  function scrollDown(list) {
    list.scrollTop = list.scrollHeight;
    list.dataset.follow = "1";
  }

  // La liste reste collée en bas, sauf si on remonte lire plus haut.
  function follow(view) {
    const list = view.list;
    if (list.dataset.follow) return;
    list.dataset.follow = "1";
    list.addEventListener("scroll", () => {
      if (!list.clientHeight) return;
      list.dataset.follow = list.scrollHeight - list.scrollTop - list.clientHeight < 40 ? "1" : "0";
      if (view.bottom) view.bottom.hidden = list.dataset.follow === "1";
    });
    view.bottom?.addEventListener("click", () => {
      scrollDown(list);
      view.bottom.hidden = true;
    });
    // Un message ouvre un petit menu : épingler, copier, modérer. Au
    // téléphone il faut un appui long : un appui simple ne fait rien.
    if (view.pin) {
      const open = (at) => {
        const li = at.target.closest?.(".mb-msg");
        if (li?.dataset.text) messageMenu(view, li, at);
      };
      if (view.long) Commun.longPress(list, open);
      else for (const ev of ["click", "contextmenu"]) list.addEventListener(ev, (e) => (e.preventDefault(), open({ x: e.clientX, y: e.clientY, target: e.target })));
      view.pin.addEventListener("click", () => pin(view, null));
      try {
        pin(view, JSON.parse(localStorage.getItem(PIN_KEY) ?? "null"));
      } catch {
        pin(view, null);
      }
    }
    if (view.size) {
      let current = 0;
      // Aussi depuis le menu « … » de la carte.
      view.zoom = (by) => (current = apply(current + by));
      const apply = (i) => {
        const n = Math.min(SIZES.length - 1, Math.max(0, i));
        list.style.fontSize = `${SIZES[n]}em`;
        localStorage.setItem(SIZE_KEY, String(n));
        return n;
      };
      current = apply(Number(localStorage.getItem(SIZE_KEY) ?? 2) || 2);
      view.size.smaller?.addEventListener("click", () => (current = apply(current - 1)));
      view.size.bigger?.addEventListener("click", () => (current = apply(current + 1)));
    }
  }

  const TIMEOUTS = [60, 600, 3600, 86400];

  /** Le menu d'un message. La modération : Twitch, compte lié seulement. */
  function messageMenu(view, li, at) {
    const { user, text, id, platform } = li.dataset;
    const items = [
      { label: t("megabox.menu.pin"), icon: "star", run: () => pin(view, { user, text }) },
      {
        label: t("megabox.menu.copy"),
        icon: "file",
        run: () => navigator.clipboard?.writeText(`${user} : ${text}`).then(() => typeof toast === "function" && toast(t("megabox.menu.copied"))).catch(() => {}),
      },
    ];
    // Lu par la voix de cet appareil, sans passer par Internet ni par le PC.
    if (view.long && window.speechSynthesis) {
      items.push({
        label: t("megabox.menu.speak"),
        icon: "sound",
        run: () => {
          speechSynthesis.cancel();
          const say = new SpeechSynthesisUtterance(`${user} : ${text.replace(/https?:\/\/\S+/g, "")}`);
          say.lang = document.documentElement.lang;
          speechSynthesis.speak(say);
        },
      });
    }
    if (platform === "twitch" && view.mod?.enabled()) {
      const act = (action, more = {}) => () => moderate(view, action, { message: Number(id), user, ...more });
      items.push(
        { label: t("twitch.mod.delete"), icon: "archive", run: act("mod_delete") },
        { label: t("megabox.menu.timeout"), icon: "moon", more: TIMEOUTS.map((s) => ({ label: t(`megabox.menu.t${s}`), run: act("mod_timeout", { seconds: s }) })) },
        { label: t("twitch.mod.ban"), icon: "bolt", danger: true, run: act("mod_ban") },
      );
    }
    Commun.openMenu(at, items, user);
  }

  async function moderate(view, action, args) {
    // Bannir se confirme toujours : ici sur le PC, par Face ID au téléphone.
    if (action === "mod_ban" && view.mod.ask && !(await view.mod.ask(args.user))) return;
    try {
      await view.mod.run(action, args);
      view.mod.say(t(`twitch.mod.done_${action.slice(4)}`, { user: args.user }), false);
    } catch (err) {
      view.mod.say(typeof humanError === "function" ? humanError(err) : String(err?.message ?? err), true);
    }
  }

  // ---------- une seule plateforme à la fois, si on veut ----------
  const ONLY_KEY = "kontrol.megabox.only";
  function filters(view, s) {
    const on = ["twitch", "kick", "youtube", "tiktok"].filter((p) => s[p]);
    const key = on.join();
    if (view.shownFilters === key) return;
    view.shownFilters = key;
    view.filterBar?.remove();
    view.filterBar = null;
    delete view.list.dataset.only;
    if (on.length < 2) return;
    const bar = document.createElement("div");
    bar.className = "mb-filters";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", t("megabox.filter"));
    const pick = (p) => {
      if (p) view.list.dataset.only = p;
      else delete view.list.dataset.only;
      if (p) localStorage.setItem(ONLY_KEY, p);
      else localStorage.removeItem(ONLY_KEY);
      for (const b of bar.children) b.setAttribute("aria-pressed", String(b.dataset.p === (p ?? "")));
      scrollDown(view.list);
    };
    for (const p of [null, ...on]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mb-filter";
      b.dataset.p = p ?? "";
      b.textContent = p ? NAMES[p] : t("megabox.filter_all");
      b.addEventListener("click", () => pick(p));
      bar.append(b);
    }
    view.list.parentElement.before(bar);
    view.filterBar = bar;
    const saved = localStorage.getItem(ONLY_KEY);
    pick(on.includes(saved) ? saved : null);
  }

  function pin(view, message) {
    if (!view.pin) return;
    const ok = message && typeof message.text === "string" && message.text;
    view.pin.hidden = !ok;
    if (!ok) {
      localStorage.removeItem(PIN_KEY);
      view.pin.replaceChildren();
      return;
    }
    const keep = { user: String(message.user ?? "").slice(0, 25), text: message.text.slice(0, 500) };
    localStorage.setItem(PIN_KEY, JSON.stringify(keep));
    const who = document.createElement("strong");
    who.textContent = `📌 ${keep.user}`;
    const what = document.createElement("span");
    what.textContent = ` : ${keep.text}`;
    view.pin.replaceChildren(who, what);
    view.pin.title = t("megabox.pin.remove");
  }

  /** Combien de messages tes mots masquent : ça se voit, rien ne disparaît en douce. */
  function masked(view, n) {
    if (!view.masked) {
      if (!n) return;
      view.masked = document.createElement("p");
      view.masked.className = "mb-masked detail small";
      view.list.parentElement.after(view.masked);
    }
    view.masked.hidden = !n;
    view.masked.textContent = n ? t("megabox.hidden_count", { n }) : "";
  }

  function add(view, messages) {
    follow(view);
    const list = view.list;
    for (const m of messages) list.append(row(m));
    while (list.children.length > KEEP) list.firstElementChild.remove();
    if (list.dataset.follow === "1") list.scrollTop = list.scrollHeight;
  }

  /** Une lecture : messages nouveaux et état. Renvoie la réponse, ou null. */
  async function tick(view) {
    if (busy) return null;
    busy = true;
    try {
      const s = await view.read({ after: last });
      if (s.phone === false && !("state" in s)) {
        view.hidden?.(true);
        return s;
      }
      view.hidden?.(false);
      words = [s.twitch, s.kick, s.youtube?.startsWith("@") && s.youtube.slice(1), s.tiktok, ...(s.mentions ?? [])].filter(Boolean).map((w) => String(w).toLowerCase());
      // Chaîne changée ou Kontrol relancé : on repart de zéro.
      if (s.last < last) {
        last = 0;
        view.list.replaceChildren();
      }
      // Mots masqués changés : la liste se refait, sans relancer les grandes cartes.
      if (last && wordsRev !== null && (s.words_rev ?? 0) !== wordsRev) {
        view.list.replaceChildren();
        s.messages = (await view.read({ after: 0 })).messages;
        last = 0;
      }
      wordsRev = s.words_rev ?? 0;
      add(view, s.messages ?? []);
      masked(view, s.hidden ?? 0);
      steps = s.steps ?? STEPS;
      // Au premier affichage, ce sont de vieux messages : rien ne ressort.
      if (last) for (const m of s.messages ?? []) big(view, m);
      last = s.last ?? last;
      view.empty.hidden = view.list.children.length > 0 || !live(s);
      filters(view, s);
      view.state(s);
      return s;
    } catch {
      return null;
    } finally {
      busy = false;
    }
  }

  /** Lit toutes les `every` ms tant que `visible()` est vrai. */
  function start(view, every) {
    stop();
    const loop = async () => {
      if (view.visible()) await tick(view);
      timer = setTimeout(loop, typeof isEco === "function" && isEco() ? every * 3 : every); // mode économie
    };
    loop();
  }

  function stop() {
    clearTimeout(timer);
    timer = null;
  }

  function reset(view) {
    last = 0;
    view.list.replaceChildren();
    for (const c of view.cards ?? []) c.close();
  }

  /** Au moins un chat connecté. */
  function live(s) {
    return s.state === "live" || s.kick_state === "live" || s.youtube_state === "live" || s.tiktok_state === "live";
  }

  /** L'état des chats en une phrase (une par plateforme si les deux sont
   *  choisies) ; `error` : au moins un chat en panne. */
  function status(s) {
    const feeds = [
      { name: "Twitch", channel: s.twitch, state: s.state, error: s.error, fallback: "megabox.twitch.offline" },
      { name: "Kick", channel: s.kick, state: s.kick_state, error: s.kick_error, fallback: "megabox.kick.offline" },
      { name: "YouTube", channel: s.youtube, state: s.youtube_state, error: s.youtube_error, fallback: "megabox.youtube.offline" },
      { name: "TikTok", channel: s.tiktok, state: s.tiktok_state, error: s.tiktok_error, fallback: "megabox.tiktok.offline" },
    ].filter((f) => f.channel);
    if (!feeds.length) return { text: t("megabox.state.off"), error: false };
    const line = (f) =>
      f.state === "error" ? t(f.error ?? f.fallback, { channel: f.channel }) : t(`megabox.state.${f.state ?? "connecting"}`, { channel: f.channel });
    const text = feeds.length === 1 ? line(feeds[0]) : feeds.map((f) => `${f.name} : ${line(f)}`).join(" · ");
    return { text, error: feeds.some((f) => f.state === "error") };
  }

  return { start, stop, tick, reset, status, bigSetting };
})();
