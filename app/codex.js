// Codex : l'aide de Kontrol, avec une vraie recherche.
//
// Il se construit tout seul à partir des textes de l'appli : chaque module
// (nom, description, mots-clés « codex.kw.* »), chaque message d'erreur
// « error.* », chaque point de « Tester ma configuration », et les fiches
// écrites à la main « codex.g.* » pour ce qu'aucun message ne nomme (LED qui
// clignotent, changer de PC…). Un module ajouté demain a donc sa fiche, et
// ses erreurs les leurs, sans rien toucher ici.
//
// Même fichier sur le PC et sur le téléphone (un test le vérifie). Chacun
// fournit codexEnabled() (les modules allumés), codexActions(fiche) (les
// boutons qui mènent au bon endroit) et openCodex(id). Rien n'est calculé
// tant que le Codex n'est pas ouvert.

/** Fiches écrites à la main : le module, la page du PC ou le test qu'elles concernent. */
const CODEX_GUIDES = {
  offline: { test: true },
  outside: { page: "phone" },
  new_phone: { page: "phone" },
  faceid: { test: true },
  new_pc: { page: "settings" },
  recovery_code: { page: "settings" },
  missing_card: { page: "modules" },
  performance: { page: "modules" },
  keyboard: { page: "settings" },
  autostart: { page: "settings", act: "autostart" },
  led_flicker: { module: "rgb" },
  openrgb: { module: "rgb" },
  obs_link: { module: "stream", page: "live" },
  clip: { module: "stream" },
  live_drops: { module: "stream" },
  alerts_icon: { module: "alerts" },
  quiet_hours: { module: "alerts", page: "alerts" },
  hotkeys: { page: "settings" },
  gear: { page: "settings", act: "gear" },
  repair: { page: "home" },
  megabox: { module: "megabox", page: "home" },
  chat_games: { module: "megabox", page: "live" },
  sounds: { page: "settings" },
  tips: { page: "settings" },
  appearance: { page: "settings" },
  succes: { page: "succes", module: "succes" },
  ios_shortcuts: { page: "phone" },
  link_phone: { page: "phone" },
  bios_power_on: { page: "settings" },
  discreet: { page: "settings", act: "discreet" },
  notes: { module: "notes", page: "home" },
  pc_off: { test: true },
  wake_on_lan: { module: "network", page: "home" },
  soundboard: { module: "soundboard", page: "home" },
  stream_pause: { module: "stream", page: "home" },
  quick_note: { module: "notes" },
  offline_actions: {},
  favorites: {},
  faceid_actions: { page: "phone" },
  phone_lock_delay: { page: "phone" },
  updates: { page: "settings" },
  backup: { page: "settings" },
  live_page: { module: "stream", page: "live" },
  moments: { module: "stream" },
  discord_live: { module: "live-prep", page: "live" },
  history: { page: "phone" },
  close_kontrol: { page: "settings" },
  files_folder: { module: "files", page: "home" },
  pause_chrono: { module: "stream", page: "home" },
  phone_comfort: {},
};
/** Erreurs qui ne viennent pas d'un module : la page du PC où ça se règle. */
const CODEX_ERROR_PAGES = { auth: "phone", faceid: "phone", pair: "phone", backup: "settings", restore: "settings" };
/** Erreurs générales qui parlent à l'utilisateur (les autres sont internes). */
const CODEX_GENERAL = ["module_disabled", "module_crashed", "module_restarted", "module_settings_reset", "module_auto_disabled", "unsupported_os", "unauthorized", "not_local"];
/** Points de « Tester ma configuration » : la page du PC où ça se règle. */
const CODEX_CHECK_PAGES = { phone: "phone", faceid: "phone", seen: "phone", recovery: "settings" };
const CODEX_WEIGHTS = { title: 3, kw: 2, mod: 1.5, body: 1 };
const CODEX_LIMIT = 20;
/** Une fiche reste affichée si elle vaut au moins 30 % de la meilleure. */
const CODEX_KEEP = 0.3;
/** Mots trop courants pour aider à chercher (« son » reste : c'est le son). */
const CODEX_STOP = new Set(
  (
    "le la les l un une des de du d au aux a et ou en dans sur sous pour par avec sans ce ces cet cette c ca cela " +
    "mon ma mes ton ta tes sa ses notre nos votre vos leur leurs je j tu il elle on nous vous ils elles me m te t se s y " +
    "ne n pas plus que qu qui quoi comment pourquoi quand est sont suis es etre ai as ont fait faire veux voudrais peux peut " +
    "puis tout toute tous toutes tres trop bien " +
    "the an and or of to in on at for with without my your his her its our their i me you he she it we they is are am be " +
    "was were do does did not no how why what when can cant cannot want would like please this that these those there here"
  ).split(" "),
);

let codexIndex = null;
/** Tous les mots des fiches : un mot connu tel quel n'est pas une faute de frappe. */
let codexVocab = null;
let codexReady = false;

const codexHas = (key) => typeof strings[key] === "string";
const codexModuleKey = (id) => `module.${id.replace(/-/g, "_")}.name`;
const codexCap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Éclairage d'OpenRGB » → « eclairage d openrgb » : sans accents ni ponctuation. */
function codexFold(s) {
  return s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function codexWords(s) {
  return [...new Set(codexFold(s).split(" ").filter((w) => w && !CODEX_STOP.has(w)))];
}

/** Un message sans ses trous ({detail}, « {name} »…) : une fiche parle en général. */
function codexPlain(s) {
  return s
    .replace(/[\s ]*\(\{\w+\}\)/g, "")
    .replace(/[\s ]*:[\s ]*\{\w+\}$/, "")
    .replace(/[«“][\s ]*\{\w+\}[\s ]*[»”]/g, "…")
    .replace(/\{\w+\}/g, "…")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** « OpenRGB ne répond pas. Ouvre-le… » → titre « OpenRGB ne répond pas », suite « Ouvre-le… ». */
function codexSplit(text) {
  const cut = (re) => {
    const m = text.match(re);
    return m && m[1].length >= 12 ? [m[1], codexCap(m[2])] : null;
  };
  const sentence = cut(/^([\s\S]+?)\.\s+(\S[\s\S]*)$/);
  if (sentence && sentence[0].length <= 80) return sentence;
  // « Macro invalide : un nom… » (en anglais, sans espace avant les deux-points).
  return cut(/^([\s\S]+?)\s?:\s+(\S[\s\S]*)$/) ?? sentence ?? [text.replace(/\.$/, ""), ""];
}

/** Toutes les fiches, faites une fois, au premier passage dans le Codex. */
function codexBuild() {
  const entries = [];
  const has = codexHas;
  const moduleIds = Object.keys(strings)
    .map((k) => k.match(/^module\.([a-z0-9_]+)\.name$/)?.[1])
    .filter(Boolean)
    .map((key) => key.replace(/_/g, "-"));
  const known = new Set(moduleIds);
  const add = (entry) => {
    const mod = entry.module ? `${t(codexModuleKey(entry.module))} ${t(`codex.kw.${entry.module.replace(/-/g, "_")}`)}` : "";
    entry.words = {
      title: codexWords(entry.title),
      kw: codexWords(entry.kw ?? ""),
      mod: entry.kind === "module" ? [] : codexWords(mod),
      body: codexWords(entry.body),
    };
    entry.folded = codexFold(entry.title);
    entries.push(entry);
  };

  for (const id of moduleIds) {
    const key = id.replace(/-/g, "_");
    add({
      id: codexModuleKey(id),
      kind: "module",
      module: id,
      title: t(codexModuleKey(id)),
      // La phrase du module, puis son mode d'emploi (« codex.how.* ») : où le
      // trouver, comment s'en servir, ce qu'il faut savoir.
      body: [`module.${key}.description`, `codex.how.${key}`].filter(has).map((k) => t(k)).join("\n\n"),
      kw: has(`codex.kw.${key}`) ? t(`codex.kw.${key}`) : "",
    });
  }
  for (const key of Object.keys(strings)) {
    const m = key.match(/^error\.([a-z0-9_]+)(?:\.([a-z0-9_.]+))?$/);
    if (!m || (!m[2] && !CODEX_GENERAL.includes(m[1]))) continue;
    const [title, body] = codexSplit(codexPlain(t(key)));
    const module = m[2] && known.has(m[1].replace(/_/g, "-")) ? m[1].replace(/_/g, "-") : undefined;
    const page = m[1] === "module_disabled" ? "modules" : CODEX_ERROR_PAGES[m[1]];
    add({ id: key, kind: "error", module, page, title, body });
  }
  for (const key of Object.keys(strings)) {
    const check = key.match(/^diag\.([a-z_]+)\.fix$/)?.[1];
    const state = key.match(/^tailscale\.([a-z_]+)$/)?.[1];
    if (check && has(`diag.${check}`)) {
      add({ id: key, kind: "check", page: CODEX_CHECK_PAGES[check], test: true, title: codexPlain(t(`diag.${check}`)), body: t(key) });
    } else if (state && state !== "check") {
      // « Dernière étape : active HTTPS… » : le nom du contrôle dit mieux de quoi il s'agit.
      let [title, body] = codexSplit(t(key));
      if (title.length < 20 || !body) [title, body] = [codexPlain(t("diag.tailscale")), t(key)];
      add({ id: key, kind: "check", page: "phone", test: true, title, body });
    }
  }
  for (const key of Object.keys(strings)) {
    const g = key.match(/^codex\.g\.([a-z0-9_]+)\.title$/)?.[1];
    if (!g) continue;
    const meta = CODEX_GUIDES[g] ?? {};
    add({
      id: key,
      kind: "guide",
      guide: g,
      module: meta.module,
      page: meta.page,
      test: meta.test,
      act: meta.act,
      title: t(key),
      body: has(`codex.g.${g}.body`) ? t(`codex.g.${g}.body`) : "",
      kw: has(`codex.g.${g}.kw`) ? t(`codex.g.${g}.kw`) : "",
    });
  }
  return entries;
}

function codexEntries() {
  if (!codexIndex) {
    codexIndex = codexBuild();
    codexVocab = new Set(codexIndex.flatMap((e) => Object.values(e.words).flat()));
  }
  return codexIndex;
}

const codexEntry = (id) => codexEntries().find((e) => e.id === id) ?? null;

/** Deux mots presque pareils (une faute de frappe, deux lettres inversées) ? */
function codexClose(a, b, max) {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > max) return false;
  let before = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (before && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
      cur.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return false;
    before = prev;
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** À quel point le mot cherché ressemble à un mot de la fiche, de 0 à 1. */
function codexWordScore(q, w, typos = true) {
  if (q === w) return 1;
  if (q.length >= 3 && w.startsWith(q)) return 0.85; // début de mot : « clign »
  if (w.length >= 3 && q.length - w.length <= 2 && q.startsWith(w)) return 0.8; // pluriel, conjugaison : « leds »
  let p = 0;
  while (p < q.length && p < w.length && q[p] === w[p]) p++;
  if (p >= 5) return 0.7; // même racine : « clignotement », « clignoter »
  if (typos && q.length >= 4 && codexClose(q, w, q.length >= 8 ? 2 : 1)) return 0.6; // « tailscle »
  return 0;
}

function codexScore(entry, tokens, phrase, enabled, known = new Set()) {
  let total = 0;
  let matched = 0;
  for (const q of tokens) {
    let best = 0;
    for (const [field, weight] of Object.entries(CODEX_WEIGHTS)) {
      for (const w of entry.words[field]) best = Math.max(best, codexWordScore(q, w, !known.has(q)) * weight);
    }
    if (best > 0) {
      matched++;
      total += best;
    }
  }
  const coverage = matched / tokens.length;
  if (!matched || (tokens.length >= 3 && coverage < 0.5)) return 0;
  let score = total * coverage * coverage;
  if (phrase.length > 3 && entry.folded.includes(phrase)) score += entry.folded.startsWith(phrase) ? 4 : 3;
  // Les fiches écrites pour un symptôme, puis les modules, passent devant les messages.
  if (entry.kind === "guide") score *= 1.15;
  if (entry.kind === "module") score *= 1.2;
  if (entry.module && enabled.has(entry.module)) score *= 1.1;
  return score;
}

/** Les fiches qui répondent le mieux à ce qui est tapé, la meilleure d'abord. */
function codexSearch(query) {
  const phrase = codexFold(query);
  let tokens = codexWords(query);
  if (!tokens.length) tokens = phrase ? phrase.split(" ") : [];
  if (!tokens.length) return [];
  const enabled = codexEnabled();
  const entries = codexEntries();
  const known = new Set(tokens.filter((q) => codexVocab.has(q)));
  const found = entries
    .map((entry) => ({ entry, score: codexScore(entry, tokens, phrase, enabled, known) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  // Les fiches qui ne partagent qu'un mot courant (« pc », « téléphone ») noieraient les bonnes.
  const floor = (found[0]?.score ?? 0) * CODEX_KEEP;
  return found
    .filter((r) => r.score >= floor)
    .slice(0, CODEX_LIMIT)
    .map((r) => r.entry);
}

/** Une fiche, prête à afficher. `over` remplace son titre, son texte ou sa nature
 *  (un point à régler montre le vrai message, avec le nom du logiciel en cause). */
function codexRow(entry, over = {}) {
  const enabled = codexEnabled();
  const meta = el("p", { className: "codex-meta" }, over.kind ?? t(`codex.kind.${entry.kind}`));
  // Téléphone verrouillé : il ne sait pas ce qui est allumé, il ne dit rien.
  if (entry.module && (typeof codexKnown !== "function" || codexKnown())) {
    const on = enabled.has(entry.module);
    const label = entry.kind === "module" ? "" : t(codexModuleKey(entry.module));
    const state = on ? (label ? "" : t("codex.module_on")) : t("codex.module_off");
    meta.append(" ", el("span", { className: `codex-mod${on ? "" : " is-off"}`, textContent: [label, state].filter(Boolean).join(" · ") }));
  }
  const li = el("li", { className: "codex-item" }, el("h3", { className: "codex-name", textContent: over.title ?? entry.title }), meta);
  li.dataset.id = entry.id;
  const text = over.body ?? entry.body;
  if (text) li.append(el("p", { className: "codex-text", textContent: text }));
  const actions = codexActions(entry, over);
  if (actions.length) li.append(el("div", { className: "codex-actions" }, ...actions));
  return li;
}

/** Ce qui s'affiche quand rien n'est tapé : des idées de recherche et les fiches pratiques. */
function codexHome() {
  const examples = $("codex-examples");
  if (!examples.childElementCount) {
    examples.append(`${t("codex.examples")} `);
    for (let i = 1; codexHas(`codex.example.${i}`); i++) {
      const b = el("button", { type: "button", className: "codex-try", textContent: t(`codex.example.${i}`) });
      b.addEventListener("click", () => {
        $("codex-q").value = b.textContent;
        codexRender();
        $("codex-q").focus();
      });
      examples.append(b, " ");
    }
  }
  // Les titres d'abord : la fiche s'ouvre quand on touche son titre.
  const guides = codexEntries().filter((e) => e.kind === "guide").map((e) => codexRow(e));
  for (const li of guides) {
    const name = li.querySelector(".codex-name");
    li.classList.add("shut");
    name.tabIndex = 0;
    name.setAttribute("role", "button");
    name.setAttribute("aria-expanded", "false");
    const flip = () => name.setAttribute("aria-expanded", String(!li.classList.toggle("shut")));
    name.addEventListener("click", flip);
    name.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), flip()));
  }
  $("codex-guides").replaceChildren(...guides);
}

function codexRender() {
  const query = $("codex-q").value.trim();
  const found = query ? codexSearch(query) : [];
  $("codex-home").hidden = Boolean(query);
  $("codex-examples").hidden = Boolean(query);
  $("codex-count").textContent = !query
    ? ""
    : found.length > 1
      ? t("codex.count", { n: found.length })
      : found.length
        ? t("codex.count_one")
        : t("codex.none", { q: query });
  $("codex-results").replaceChildren(...found.map((e) => codexRow(e)));
  if (found.length && ($("codex-q")?.value ?? "").trim().length >= 3) window.KontrolSucces?.hit("codex");
  if (!query) codexHome();
  window.kontrolCodexApp?.(query);
  codexFrame();
}

/** La case des résultats n'apparaît que quand elle a quelque chose à dire ; la croix, que s'il y a du texte. */
function codexFrame() {
  const box = $("codex-found");
  if (box) box.hidden = !$("codex-results").childElementCount && !$("codex-count").textContent;
  const clear = $("codex-clear");
  if (clear) clear.hidden = !$("codex-q").value;
}

/** Le Codex s'ouvre : la première fois, ses fiches sont faites. */
function codexOpen() {
  codexReady = true;
  codexRender();
}

/** Ouvre le Codex sur une fiche précise (« En savoir plus » d'une carte). */
function codexShow(id) {
  const entry = codexEntry(id);
  $("codex-q").value = "";
  codexRender();
  if (!entry) return;
  const row = codexRow(entry);
  row.classList.add("is-sought");
  $("codex-results").replaceChildren(row);
  codexFrame();
  row.scrollIntoView({ block: "nearest" });
  // Le focus va sur la fiche demandée : un lecteur d'écran la lit tout de suite.
  const name = row.querySelector(".codex-name");
  name.tabIndex = -1;
  name.focus({ preventScroll: true });
}

/** Un lien « En savoir plus » vers une fiche, pour les cartes. */
function codexLink(id) {
  const b = el("button", { type: "button", className: "link link-btn codex-link", textContent: t("codex.more") });
  b.addEventListener("click", () => openCodex(id));
  return b;
}

function wireCodex() {
  const input = $("codex-q");
  if (!input) return;
  let timer = 0;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => codexReady && codexRender(), 60);
  });
  $("codex-clear")?.addEventListener("click", () => {
    input.value = "";
    codexRender();
    input.focus();
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) {
      e.stopPropagation();
      input.value = "";
      codexRender();
    }
  });
}

wireCodex();
