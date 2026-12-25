// Succès : la page des 50 défis et leurs récompenses (sons, couleurs,
// thèmes, accessoires du requin, titres). Les compteurs sont gardés sur le
// PC par le module « succes » : ici, seulement l'affichage, les petits
// signaux de l'interface (hit) et l'application des récompenses choisies.
// Jamais de message pendant un live : il attend la fin.
// Le même fichier sur le PC et le téléphone.

const KontrolSucces = (() => {
  const SEEN = "kontrol.succes.seen";
  /** Menu de test (PC seulement) : Ctrl + Alt + Maj + D l'affiche ou le cache. */
  const DEBUG = "kontrol.succes.debug";
  const debugOn = () => {
    try {
      return localStorage.getItem(DEBUG) === "1";
    } catch {
      return false;
    }
  };
  const CATS = ["debut", "pc", "auto", "stream", "secu", "fidele", "secret"];
  const KINDS = ["sound", "color", "theme", "accessory", "title"];
  /** Couleurs d'accent. */
  const COLORS = {
    lagon: "#1fb5c9",
    menthe: "#3ddc97",
    corail: "#ff6f61",
    kraft: "#c8a26b",
    aube: "#ffb38a",
    lavande: "#b39ddb",
    or_pale: "#e6c97a",
  };
  // Thèmes : ink, panel, card, well, seam, thread, thread-ink, muted, sage, stitch (les clés du PC).
  const THEMES = {
    // Du vrai carton kraft : clair, avec un texte brun foncé (et un tampon rouge).
    carton: ["#9c7a50", "#b18d61", "#caa679", "#bd986a", "#8a6942", "#24170a", "#f6ead6", "#4a331c", "#5e4428", "#a8321b"],
    nuit_etoilee: ["#070b1f", "#0b1029", "#121a3d", "#19234f", "#26336b", "#eef0ff", "#070b1f", "#a3abd6", "#8890c0", "#ffd76a"],
    disco: ["#14061f", "#1a0829", "#250c3a", "#30114b", "#4a1d6e", "#fff0fb", "#14061f", "#d6a6e6", "#b48ac4", "#00e5ff"],
    grand_large: ["#04161c", "#061d25", "#0a2a35", "#0f3744", "#1a5161", "#e6f7fb", "#04161c", "#94c6d3", "#7fb0bd", "#2ec4d6"],
    engrenages: ["#161514", "#1c1b19", "#262421", "#302d29", "#46423b", "#ece6dc", "#161514", "#b0a798", "#958d80", "#c08a3e"],
    megabox: ["#0d0b1a", "#121022", "#1a1731", "#221e40", "#352f5e", "#f1efff", "#0d0b1a", "#aaa5d1", "#8d88b8", "#9146ff"],
    chrono: ["#101010", "#151515", "#1f1f1f", "#292929", "#3d3d3d", "#f5f5f5", "#101010", "#a9a9a9", "#8a8a8a", "#ff3b30"],
    cinema: ["#0e0b0b", "#140f0f", "#1e1616", "#291d1d", "#3e2a2a", "#f6ead8", "#0e0b0b", "#c2ab90", "#9e8a76", "#e2b33c"],
    coffre: ["#0c1114", "#10171b", "#172126", "#1e2b31", "#2e4049", "#e3edf0", "#0c1114", "#9fb3ba", "#86999f", "#5fd3a5"],
    abysses: ["#020b14", "#03101c", "#061a2b", "#09243a", "#103755", "#dff3ff", "#020b14", "#8fb7cf", "#7aa0b6", "#3fe0ff"],
    beta: ["#121212", "#171717", "#202020", "#2a2a2a", "#3d3d3d", "#e8e8e8", "#121212", "#a5a5a5", "#8a8a8a", "#ffcc00"],
    neon_nuit: ["#05010a", "#09030f", "#120619", "#1a0a24", "#2c1240", "#fbefff", "#05010a", "#c39bd6", "#a083b4", "#39ff14"],
    requin_dore: ["#14110a", "#1a160d", "#252014", "#30291a", "#4a3f26", "#fff4d6", "#14110a", "#d2be8a", "#b0a079", "#ffc531"],
  };
  const PC_KEYS = ["ink", "panel", "card", "well", "seam", "thread", "thread-ink", "muted", "sage", "stitch"];
  /** Les mêmes couleurs sur le téléphone (comme « Même thème sur le téléphone »). */
  const phoneVars = (p) => ({ bg: p[0], card: p[2], "card-press": p[3], text: p[5], muted: p[7], accent: p[9], "accent-press": p[9], track: p[3] });
  // Les accessoires du requin : dessinés pour le logo (repère 512 × 512, posés
  // pile dessus). Contour crème comme le logo, traits épais pour rester
  // lisibles en petit. Pas d'attribut « style » (la sécurité de la page le refuse).
  const C = "#f1ead9";
  const GOLD = "#e8b931";
  const ACC_SVG = {
    // Lunettes de soleil sur l'œil, la branche vers l'arrière de la tête.
    lunettes: `<g stroke="${C}" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">
      <path d="M128 206 L196 212" fill="none"/>
      <path d="M190 198 H294 L286 244 Q246 272 202 250 Z" fill="#0c0c0c"/>
      <path d="M304 202 H384 L374 242 Q340 264 310 248 Z" fill="#0c0c0c"/>
      <path d="M294 208 Q299 198 304 208" fill="none"/></g>
      <path d="M210 214 L254 210" stroke="#7fd0ff" stroke-width="9" stroke-linecap="round" opacity=".9"/>
      <path d="M318 216 L350 214" stroke="#7fd0ff" stroke-width="8" stroke-linecap="round" opacity=".9"/>`,
    // Une bouée rayée autour du ventre : l'arrière ne dépasse que sur les côtés.
    bouee: `<path d="M55 350 A175 40 0 0 1 88 326.5 M365 324.5 A175 40 0 0 1 405 350" fill="none" stroke="#111" stroke-width="50" stroke-linecap="butt"/>
      <path d="M55 350 A175 40 0 0 1 88 326.5 M365 324.5 A175 40 0 0 1 405 350" fill="none" stroke="#9e1b26" stroke-width="36" stroke-linecap="butt"/>
      <path d="M55 350 A175 40 0 0 1 88 326.5 M365 324.5 A175 40 0 0 1 405 350" fill="none" stroke="#c9c9c9" stroke-width="36" stroke-linecap="butt" stroke-dasharray="22 60"/>
      <path d="M55 350 A175 40 0 0 0 405 350" fill="none" stroke="#111" stroke-width="50" stroke-linecap="butt"/>
      <path d="M55 350 A175 40 0 0 0 405 350" fill="none" stroke="#e63946" stroke-width="36" stroke-linecap="butt"/>
      <path d="M55 350 A175 40 0 0 0 405 350" fill="none" stroke="#fff" stroke-width="36" stroke-linecap="butt" stroke-dasharray="58 58" stroke-dashoffset="20"/>
      <path d="M80 358 A160 30 0 0 0 380 358" fill="none" stroke="#fff" stroke-width="5" stroke-opacity=".55"/>`,
    // La sacoche de facteur : la sangle en travers, le sac jaune sur le côté.
    casquette: `<path d="M326 352 L150 436" stroke="${C}" stroke-width="30" stroke-linecap="round"/>
      <path d="M326 352 L150 436" stroke="#7a4a1c" stroke-width="18" stroke-linecap="round"/>
      <rect x="86" y="398" width="116" height="84" rx="14" fill="#f2c230" stroke="${C}" stroke-width="10"/>
      <path d="M86 424 H202" stroke="#b8860b" stroke-width="10"/>
      <path d="M126 446 l18 14 18 -14" fill="none" stroke="#7a4a1c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
    // Une longue-vue en laiton, l'œil collé dedans.
    jumelles: `<g stroke="${C}" stroke-width="9" stroke-linejoin="round">
      <path d="M228 220 L278 206 L288 250 L240 264 Z" fill="#7a5512"/>
      <path d="M276 200 L362 176 L376 232 L290 254 Z" fill="#d9a42a"/>
      <path d="M360 166 L456 138 L474 206 L376 238 Z" fill="#f2c94c"/></g>
      <path d="M286 214 L366 192" stroke="#fff3c4" stroke-width="7" stroke-linecap="round" opacity=".85"/>
      <path d="M372 182 L460 156" stroke="#fff3c4" stroke-width="8" stroke-linecap="round" opacity=".85"/>
      <path d="M362 174 L376 234 M276 202 L288 252" stroke="#5a3d0a" stroke-width="8"/>
      <ellipse cx="465" cy="172" rx="9" ry="34" transform="rotate(-16 465 172)" fill="#8fd8ff" stroke="${C}" stroke-width="6"/>`,
    // Un nœud papillon rouge sous la mâchoire.
    noeud: `<g stroke="${C}" stroke-width="9" stroke-linejoin="round" fill="#e63946" transform="translate(226 338) scale(1.35) translate(-226 -338)">
      <path d="M226 338 L168 306 L162 372 Z"/><path d="M226 338 L284 306 L290 372 Z"/>
      <rect x="208" y="320" width="36" height="36" rx="9" fill="#b51f2c"/></g>`,
    // Le casque de stream doré par-dessus le chapeau, l'écouteur côté oreille.
    casque: `<path d="M150 236 C140 40 330 10 372 150" fill="none" stroke="${C}" stroke-width="32" stroke-linecap="round"/>
      <path d="M150 236 C140 40 330 10 372 150" fill="none" stroke="${GOLD}" stroke-width="18" stroke-linecap="round"/>
      <rect x="112" y="196" width="76" height="104" rx="30" fill="#1a1a1a" stroke="${C}" stroke-width="10"/>
      <rect x="128" y="212" width="44" height="72" rx="18" fill="${GOLD}"/>
      <path d="M150 300 Q170 330 232 318" fill="none" stroke="${C}" stroke-width="9" stroke-linecap="round"/>
      <circle cx="238" cy="316" r="12" fill="#1a1a1a" stroke="${C}" stroke-width="6"/>`,
    // L'étoile de shérif sur la poitrine.
    etoile: `<path d="M198 300 L213 336 L252 338 L222 362 L232 400 L198 379 L164 400 L174 362 L144 338 L183 336 Z" fill="${GOLD}" stroke="${C}" stroke-width="10" stroke-linejoin="round"/>
      <circle cx="198" cy="354" r="12" fill="#b8860b"/>`,
    // Un micro rétro de radio, sur son pied, devant le requin.
    micro: `<path d="M60 512 V430 Q60 400 110 392" fill="none" stroke="${C}" stroke-width="22" stroke-linecap="round"/>
      <path d="M60 512 V430 Q60 400 110 392" fill="none" stroke="#555" stroke-width="10" stroke-linecap="round"/>
      <rect x="102" y="300" width="74" height="104" rx="37" fill="#bfc5cc" stroke="${C}" stroke-width="10"/>
      <path d="M112 334 H166 M110 352 H168 M112 370 H166" stroke="#5d646b" stroke-width="7"/>
      <rect x="96" y="344" width="86" height="16" rx="6" fill="#2b2b2b"/>`,
    // Le bandeau rouge de ninja à la place du ruban du chapeau, noué sur le côté.
    ninja: `<path d="M134 160 Q250 126 352 148 L354 178 Q250 162 134 200 Z" fill="#c1121f" stroke="${C}" stroke-width="9" stroke-linejoin="round"/>
      <path d="M140 176 C110 160 80 186 40 170 L48 196 C82 206 112 190 138 192" fill="#c1121f" stroke="${C}" stroke-width="9" stroke-linejoin="round"/>
      <path d="M140 184 C116 206 96 236 62 244 L74 266 C110 254 128 224 146 198" fill="#a10e1a" stroke="${C}" stroke-width="9" stroke-linejoin="round"/>
      <circle cx="140" cy="184" r="15" fill="#a10e1a" stroke="${C}" stroke-width="8"/>`,
    // Le capitaine : un galon d'or sur le bord du chapeau et une ancre dorée.
    capitaine: `<path d="M108 204 Q250 238 402 210" fill="none" stroke="${GOLD}" stroke-width="16" stroke-dasharray="22 8" stroke-linecap="round"/>
      <g fill="none" stroke="${GOLD}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="196" cy="92" r="11"/><path d="M196 103 V150 M178 118 H214 M166 134 Q172 156 196 156 Q220 156 226 134"/></g>`,
  };

  let view = null;
  let opts = null;
  let painted = { theme: "", color: "" };
  let taps = [];
  const waiting = [];
  /** Les signaux arrivés avant la première lecture. */
  const early = new Set();

  const isPc = () => opts?.pc === true;
  const onAir = () => {
    try {
      return typeof Live !== "undefined" && Live.onAir?.() === true;
    } catch {
      return false;
    }
  };
  /** Le nom d'une récompense (« Menthe ») ; `long` : avec son genre (« couleur Menthe »). */
  const nameOf = (kind, id, long = false) => {
    const name = t(kind === "sound" ? `sounds.pack.${id}` : `succes.reward.${kind}.${id}`);
    return long ? t(`succes.with.${kind}`, { name }) : name;
  };
  const make = (tag, props = {}, kids = []) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };

  // ---------- récompenses ----------
  function has(kind, id) {
    return !!view?.rewards?.[kind]?.includes(id);
  }
  function chosen(kind) {
    const id = view?.chosen?.[kind] ?? "";
    return id && has(kind, id) ? id : "";
  }
  /** Le succès qui débloque une récompense. */
  function source(kind, id) {
    return view?.list?.find((d) => d.rewards.some((r) => r.kind === kind && r.id === id))?.id ?? "";
  }

  /** Applique la couleur, le thème et l'accessoire choisis (ou les retire). */
  function paint() {
    const root = document.documentElement;
    const theme = chosen("theme");
    const color = chosen("color");
    // Retenu avant de rappeler l'apparence (qui rappelle paint).
    const prev = painted;
    painted = { theme, color };
    if (theme && THEMES[theme]) {
      const p = THEMES[theme];
      if (isPc()) PC_KEYS.forEach((k, i) => root.style.setProperty(`--${k}`, p[i]));
      else for (const [k, v] of Object.entries(phoneVars(p))) root.style.setProperty(`--${k}`, v);
      root.style.colorScheme = theme === "carton" ? "light" : "dark";
    } else if (prev.theme) {
      // Retour au thème de l'apparence.
      if (isPc() && typeof applyAppearance === "function" && typeof ap !== "undefined" && ap) applyAppearance(ap);
      else if (!isPc() && typeof applyPcTheme === "function") {
        let saved = null;
        try {
          saved = JSON.parse(localStorage.getItem("kontrol.theme") || "null");
        } catch {}
        applyPcTheme(saved);
      }
    }
    if (color && COLORS[color]) {
      root.style.setProperty(isPc() ? "--stitch" : "--accent", COLORS[color]);
      if (!isPc()) root.style.setProperty("--accent-press", COLORS[color]);
    } else if (prev.color && !theme && !prev.theme) {
      if (isPc() && typeof applyAppearance === "function" && typeof ap !== "undefined" && ap) applyAppearance(ap);
      else if (!isPc()) root.style.removeProperty("--accent"), root.style.removeProperty("--accent-press");
    }
    document.body.classList.toggle("abysses", theme === "abysses");
    // La matière du thème (carton, or, métal…) : matieres.css.
    if (theme && THEMES[theme]) root.dataset.matiere = theme;
    else delete root.dataset.matiere;
    const acc = chosen("accessory");
    for (const logo of document.querySelectorAll(".brand .logo, #menu-open .logo")) {
      const holder = logo.parentElement;
      holder.classList.add("has-acc");
      let badge = holder.querySelector(":scope > .shark-acc");
      if (!acc) {
        badge?.remove();
        continue;
      }
      if (!badge) {
        badge = accessorySvg(acc);
        holder.insertBefore(badge, logo.nextSibling);
      } else if (badge.dataset.acc !== acc) badge.replaceWith((badge = accessorySvg(acc)));
      // Posé pile sur l'icône, où qu'elle soit dans son cadre.
      badge.style.left = `${logo.offsetLeft}px`;
      badge.style.top = `${logo.offsetTop}px`;
      badge.style.width = `${logo.offsetWidth}px`;
      badge.style.height = `${logo.offsetHeight}px`;
    }
  }

  /** Le dessin d'un accessoire, à poser sur le logo. */
  function accessorySvg(acc) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 512 512");
    svg.setAttribute("class", "shark-acc");
    svg.setAttribute("aria-hidden", "true");
    svg.dataset.acc = acc;
    svg.innerHTML = ACC_SVG[acc] ?? "";
    return svg;
  }

  /** Le requin en grand avec l'accessoire choisi (page Succès). */
  function preview() {
    const src = document.querySelector(".brand .logo, #menu-open .logo")?.getAttribute("src") ?? "";
    const box = make("div", { className: "succes-preview has-acc" }, [make("img", { src, alt: "", className: "succes-preview-logo" })]);
    const acc = chosen("accessory");
    if (acc && ACC_SVG[acc]) box.append(accessorySvg(acc));
    return box;
  }

  // ---------- messages ----------
  function tell(id) {
    const d = view?.list?.find((x) => x.id === id);
    if (!d || typeof toast !== "function") return;
    const reward = d.rewards.map((r) => nameOf(r.kind, r.id, true)).join(", ");
    toast(t("succes.unlocked", { name: t(`succes.${id}.name`), reward }), { duration: 7000 });
    window.KontrolSounds?.play("ok");
  }
  function flush() {
    if (onAir()) return;
    waiting.splice(0).forEach((id, i) => setTimeout(() => tell(id), i * 1500));
  }
  /** Les succès obtenus depuis la dernière fois sur cet appareil. */
  function announce() {
    const got = (view?.list ?? []).filter((d) => d.got).map((d) => d.id);
    let seen = null;
    try {
      seen = JSON.parse(localStorage.getItem(SEEN) || "null");
    } catch {}
    try {
      localStorage.setItem(SEEN, JSON.stringify(got));
    } catch {}
    // La toute première fois : rien d'annoncé (ce sont des succès d'avant).
    if (!Array.isArray(seen)) return;
    waiting.push(...got.filter((id) => !seen.includes(id) && !waiting.includes(id)));
    flush();
  }

  // ---------- appels ----------
  async function refresh() {
    if (!opts) return null;
    // Le téléphone cache la carte quand le module est éteint : rien à demander.
    if (!isPc() && opts.box?.hidden && view === null && !early.size) return null;
    try {
      view = await opts.call("list");
    } catch {
      view = null;
    }
    paint();
    render();
    if (view) announce();
    window.dispatchEvent(new CustomEvent("kontrol-succes"));
    if (view && early.size) {
      const ids = [...early];
      early.clear();
      for (const id of ids) await hit(id);
    }
    return view;
  }

  /** Un défi réussi dans l'interface (le PC vérifie que c'en est un). */
  async function hit(id) {
    if (!opts) return;
    if (!view) {
      early.add(id);
      return;
    }
    const d = view.list.find((x) => x.id === id);
    if (!d || d.got) return;
    try {
      view = await opts.call("hit", { id });
      paint();
      render();
      announce();
      window.dispatchEvent(new CustomEvent("kontrol-succes"));
    } catch {
      // Module éteint : rien.
    }
  }

  async function choose(kind, id) {
    if (!opts || !view) return;
    try {
      view = await opts.call("choose", { kind, id });
    } catch {
      return;
    }
    paint();
    render();
    window.dispatchEvent(new CustomEvent("kontrol-succes"));
    if (kind === "sound") window.KontrolSounds?.play("ok", true);
  }

  /** Le requin a faim : 10 appuis de suite sur l'icône (moins d'1 s entre deux). */
  function tapShark() {
    const now = Date.now();
    if (taps.length && now - taps[taps.length - 1] > 1000) taps = [];
    taps.push(now);
    if (taps.length >= 10) {
      taps = [];
      hit("requin_faim");
    }
  }

  // ---------- la page ----------
  function picker(kind) {
    const all = [];
    const seen = new Set();
    for (const d of view.list) {
      for (const r of d.rewards) {
        if (r.kind === kind && !seen.has(r.id)) {
          seen.add(r.id);
          all.push(r.id);
        }
      }
    }
    for (const id of view.rewards?.[kind] ?? []) if (!seen.has(id)) all.unshift(id);
    const select = make("select", { id: `succes-pick-${kind}` });
    select.append(make("option", { value: "", textContent: t(kind === "sound" ? "sounds.pack.doux" : "succes.none") }));
    for (const id of all) {
      if (kind === "sound" && id === "doux") continue;
      const open = has(kind, id);
      select.append(make("option", { value: id, disabled: !open, textContent: (open ? "" : "🔒 ") + nameOf(kind, id) }));
    }
    select.value = chosen(kind);
    select.addEventListener("change", () => choose(kind, select.value));
    const label = make("label", { htmlFor: select.id, textContent: t(`succes.kind.${kind}`) });
    return make("div", { className: "field succes-pick" }, [label, select]);
  }

  function item(d) {
    const hide = d.secret && !d.got;
    const li = make("li", { className: `succes${d.got ? " got" : ""}${d.soon ? " soon" : ""}` });
    const name = make("strong", { textContent: hide ? t("succes.secret") : t(`succes.${d.id}.name`) });
    const how = make("span", { textContent: hide ? t("succes.secret_how") : t(`succes.${d.id}.how`) });
    li.append(name, how);
    if (d.soon && !d.got) li.append(make("em", { className: "succes-tag", textContent: t("succes.soon") }));
    else if (!d.got && d.goal > 1) {
      li.append(make("progress", { max: d.goal, value: d.count }), make("small", { textContent: t("succes.progress", { count: d.count, goal: d.goal }) }));
    }
    const reward = hide ? t("succes.secret_reward") : d.rewards.map((r) => nameOf(r.kind, r.id, true)).join(", ");
    li.append(make("small", { className: "succes-reward", textContent: t(d.got ? "succes.reward_got" : "succes.reward", { reward }) }));
    // Sur le téléphone : une image à partager, faite ici.
    if (d.got && typeof window.kontrolShareSucces === "function") {
      const title = t(`succes.${d.id}.name`);
      const date = d.got > 1 ? new Date(d.got * 1000).toLocaleDateString(document.documentElement.lang, { day: "numeric", month: "long", year: "numeric" }) : "";
      const b = make("button", { type: "button", className: "link-btn", textContent: t("succes.share") });
      b.setAttribute("aria-label", t("succes.share_name", { name: title }));
      b.addEventListener("click", () => press(b, () => window.kontrolShareSucces(title, date)));
      li.append(b);
    }
    return li;
  }

  function render() {
    const box = opts?.box;
    if (!box) return;
    const off = box.querySelector(".succes-off");
    const body = box.querySelector(".succes-body");
    if (off) off.hidden = !!view;
    if (!body) return;
    body.hidden = !view;
    if (!view) return;
    const title = chosen("title");
    const head = make("p", { className: "succes-head" }, [
      make("strong", { textContent: t("succes.count", { got: view.got, total: view.total }) }),
    ]);
    if (title) head.append(make("span", { className: "succes-title", textContent: t(`succes.reward.title.${title}`) }));
    const rewards = make("div", { className: "succes-rewards" }, [make("h3", { textContent: t("succes.rewards") }), preview(), ...KINDS.map(picker)]);
    const lists = CATS.map((cat) => {
      const shown = view.list.filter((d) => d.cat === cat && !d.hidden);
      if (!shown.length) return null;
      const done = shown.filter((d) => d.got).length;
      return make("section", { className: "succes-cat" }, [
        make("h3", { textContent: `${t(`succes.cat.${cat}`)} · ${done}/${shown.length}` }),
        make("ul", { className: "succes-list" }, shown.map(item)),
      ]);
    }).filter(Boolean);
    const kids = [head, rewards, ...lists];
    if (isPc() && debugOn()) kids.unshift(debugBox());
    if (isPc()) {
      const reset = make("button", { type: "button", className: "btn ghost small", textContent: t("succes.reset") });
      reset.addEventListener("click", async () => {
        if (!(await Commun.ask({ title: t("succes.reset"), body: t("succes.reset_confirm"), yes: t("succes.reset"), danger: true }))) return;
        try {
          view = await opts.call("reset");
          try {
            localStorage.setItem(SEEN, "[]");
          } catch {}
        } catch {}
        paint();
        render();
        window.dispatchEvent(new CustomEvent("kontrol-succes"));
      });
      kids.push(make("p", { className: "succes-foot" }, [reset]));
    }
    // Garde le menu ouvert pendant un choix : on ne redessine pas un select qui a le focus.
    if (body.contains(document.activeElement) && document.activeElement.tagName === "SELECT") {
      // Mais l'aperçu du requin et le titre suivent tout de suite le choix.
      body.querySelector(".succes-preview")?.replaceWith(rewards.querySelector(".succes-preview"));
      body.querySelector(".succes-head")?.replaceWith(head);
      return;
    }
    body.replaceChildren(...kids);
  }

  // ---------- menu de test (PC) ----------
  async function debugCall(action, args = {}) {
    try {
      view = await opts.call(action, args);
    } catch (e) {
      if (typeof toast === "function") toast(typeof humanError === "function" ? humanError(e) : String(e), { error: true });
      return;
    }
    paint();
    render();
    if (action === "debug_give") announce();
    else {
      // Tout d'un coup : pas 50 messages à la suite.
      waiting.length = 0;
      try {
        localStorage.setItem(SEEN, JSON.stringify(view.list.filter((d) => d.got).map((d) => d.id)));
      } catch {}
    }
    window.dispatchEvent(new CustomEvent("kontrol-succes"));
  }

  function debugBox() {
    const btn = (label, run, cls = "btn ghost small") => {
      const b = make("button", { type: "button", className: cls, textContent: label });
      b.addEventListener("click", run);
      return b;
    };
    const top = make("div", { className: "succes-debug-row" }, [
      btn(t("succes.debug.all"), () => debugCall("debug_all"), "btn small"),
      btn(t("succes.debug.none"), async () => (await Commun.ask({ title: t("succes.reset"), body: t("succes.reset_confirm"), yes: t("succes.reset"), danger: true })) && debugCall("reset")),
      btn(t("succes.debug.message"), () => {
        const d = view.list.find((x) => x.got) ?? view.list[0];
        waiting.push(d.id);
        flush();
      }),
      btn(t("succes.debug.hide"), () => toggleDebug(false)),
    ]);
    const sounds = make("div", { className: "succes-debug-row" }, [
      make("strong", { textContent: t("succes.debug.sounds") }),
      ...(window.KontrolSounds?.packs() ?? []).map((name) =>
        make("span", { className: "succes-debug-sound" }, [
          make("span", { textContent: t(`sounds.pack.${name}`) }),
          btn("✓", () => window.KontrolSounds.play("ok", true, name)),
          btn("✗", () => window.KontrolSounds.play("error", true, name)),
        ]),
      ),
    ]);
    const list = make(
      "ul",
      { className: "succes-debug-list" },
      view.list.map((d) =>
        make("li", {}, [
          make("span", { textContent: `${d.n}. ${t(`succes.${d.id}.name`)}${d.secret ? " 🔒" : ""}${d.soon ? " ⏳" : ""}` }),
          btn(t(d.got ? "succes.debug.take" : "succes.debug.give"), () => debugCall("debug_give", { id: d.id, on: !d.got })),
        ]),
      ),
    );
    return make("section", { className: "succes-debug" }, [
      make("h3", { textContent: t("succes.debug.title") }),
      make("p", { className: "detail", textContent: t("succes.debug.hint") }),
      top,
      sounds,
      list,
    ]);
  }

  function toggleDebug(on) {
    try {
      if (on) localStorage.setItem(DEBUG, "1");
      else localStorage.removeItem(DEBUG);
    } catch {}
    render();
    if (typeof toast === "function") toast(t(on ? "succes.debug.shown" : "succes.debug.hidden"));
  }

  /** Démarre la page : `call(action, args)` vers le module, `box` la carte, `pc` vrai sur le PC. */
  function start(o) {
    opts = o;
    if (isPc()) {
      document.addEventListener("keydown", (e) => {
        if (e.ctrlKey && e.altKey && e.shiftKey && e.code === "KeyD") {
          e.preventDefault();
          toggleDebug(!debugOn());
          if (debugOn() && typeof showPage === "function" && view) showPage("succes");
        }
      });
    }
    for (const logo of document.querySelectorAll(".brand .logo, #menu-open .logo")) logo.addEventListener("click", tapShark);
    refresh();
    // Le téléphone ne reçoit pas les évènements du PC : il regarde de temps en temps.
    setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, isPc() ? 120_000 : 30_000);
    setInterval(flush, 30_000);
  }

  return { start, refresh, hit, has, chosen, source, choose, paint, tapShark, on: () => !!view };
})();
window.KontrolSucces = KontrolSucces;
