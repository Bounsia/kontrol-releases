"use strict";
// Kontrol by Bounsia — « Santé du PC » : la poussière, les programmes qui se
// lancent avec Windows et la place des disques, dans une seule vue. La carte de
// l'onglet Contrôle la résume et l'ouvre. Rien de neuf n'est mesuré ici : ce
// sont les modules « Dépoussiérage » et « Démarrage de Windows » qui parlent.
window.kontrolSante = (() => {
  // Les deux cartes d'avant ne font plus qu'une : épinglée, déplacée ou repliée,
  // elle le reste. Cachée seulement si les deux l'étaient.
  const OLD = ["x-dust", "x-startup"];
  const NEW = "x-sante";
  function moved(list, hidden = false) {
    if (!list.some((id) => OLD.includes(id))) return list;
    if (hidden && !OLD.every((id) => list.includes(id))) return list.filter((id) => !OLD.includes(id));
    return [...new Set(list.map((id) => (OLD.includes(id) ? NEW : id)))];
  }
  for (const key of ["pins", "order", "folded", "cardsoff"]) {
    try {
      const list = JSON.parse(localStorage.getItem(`kontrol.${key}`));
      if (!Array.isArray(list)) continue;
      const next = moved(list, key === "cardsoff");
      if (next !== list) localStorage.setItem(`kontrol.${key}`, JSON.stringify(next));
    } catch {
      // Liste abîmée : celui qui la lit s'en occupe.
    }
  }

  const sheet = $("sante");
  const degrees = (n) => t("health.temp", { n: Number(n).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 }) });
  const say = (id, text) => {
    $(id).textContent = text;
    $(id).hidden = !text;
  };

  // ---------- la courbe ----------
  const W = 300;
  const H = 60;
  const svg = (tag, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };

  /** Un point par jour de jeu : les premiers jours, un trou, puis les derniers. */
  function curve(game) {
    const box = $("sante-curve");
    const [base, recent] = [game?.base ?? [], game?.recent ?? []];
    const all = [...base, ...recent];
    box.hidden = all.length < 2;
    box.replaceChildren();
    if (box.hidden) return;
    const [low, high] = [Math.min(...all), Math.max(...all)];
    // Au moins 10 °C de haut : un degré de plus ne dessine pas une montagne.
    const span = Math.max(10, high - low);
    const floor = (low + high - span) / 2;
    const slots = all.length + (recent.length ? 1 : 0);
    const xy = (v, i) => [((i + 0.5) * W) / slots, H - 4 - ((v - floor) / span) * (H - 8)];
    const points = [...base.map((v, i) => [v, i, "health.before"]), ...recent.map((v, i) => [v, base.length + 1 + i, "health.recent"])];
    const line = (list) => {
      const at = list.map(([v, i]) => xy(v, i));
      if (at.length === 1) at.splice(0, 1, [at[0][0] - 3, at[0][1]], [at[0][0] + 3, at[0][1]]);
      return svg("polyline", { class: "dp-line", points: at.map((c) => c.map((n) => n.toFixed(1)).join(",")).join(" ") });
    };
    const range = t("health.range", { low: degrees(low), high: degrees(high) });
    const value = el("span", { className: "dp-value", textContent: range });
    const values = game.now == null ? "" : ` ${t("health.before")} : ${degrees(game.before)}. ${t("health.last_days", { n: recent.length })} : ${degrees(game.now)}.`;
    const drawing = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": `${t("health.curve")}. ${range}.${values}` });
    drawing.append(svg("line", { x1: 0, x2: W, y1: H - 1, y2: H - 1, class: "dp-base" }), line(points.slice(0, base.length)), ...(recent.length ? [line(points.slice(base.length))] : []));
    const plot = el("div", { className: "dp-plot" });
    plot.append(drawing);
    // Le doigt sur la courbe : la température de ce jour-là.
    let mark = null;
    const read = (e) => {
      const r = drawing.getBoundingClientRect();
      const at = ((e.clientX - r.left) / r.width) * slots - 0.5;
      const near = points.reduce((a, b) => (Math.abs(b[1] - at) < Math.abs(a[1] - at) ? b : a));
      const [x] = xy(near[0], near[1]);
      mark?.remove();
      drawing.append((mark = svg("line", { x1: x, x2: x, y1: 0, y2: H, class: "dp-mark" })));
      value.textContent = `${t(near[2])} : ${degrees(near[0])}`;
    };
    plot.addEventListener("pointermove", read);
    plot.addEventListener("pointerdown", read);
    plot.addEventListener("pointerleave", () => (mark?.remove(), (value.textContent = range)));
    const axis = el("div", { className: "dp-axis" }, el("span", { textContent: t("health.before") }), ...(recent.length ? [el("span", { textContent: t("health.recent") })] : []));
    axis.setAttribute("aria-hidden", "true");
    box.append(el("div", { className: "dp-head" }, el("span", { textContent: t("health.curve") }), value), plot, axis);
  }

  // ---------- la poussière ----------
  function dust(s) {
    const word = !s.sensor ? "" : s.due ? "due" : s.learning ? "learning" : "fine";
    const text = word ? t(`health.${word}`) : t("dust.no_sensor");
    $("dust-state").textContent = $("sante-dust").textContent = text;
    for (const id of ["sante-dust-part", "x-sante"]) $(id).classList.toggle("dusty", s.due === true);
    say("dust-why", word === "learning" ? t("dust.learning", { n: s.days, max: s.days_needed }) : word ? t(`health.${word}_why`) : "");
    curve(s.sensor ? s.game : null);
    const both = s.sensor && s.game?.now != null;
    $("sante-values").hidden = !both;
    if (both) {
      $("sante-before").textContent = degrees(s.game.before);
      $("sante-now").textContent = degrees(s.game.now);
      $("sante-days").textContent = t("health.last_days", { n: s.game.recent.length });
    }
    // Un PC plus ancien n'envoie ni « game » ni « gpu » : rien n'est affirmé.
    say("sante-no-curve", !s.sensor || s.game || !("game" in s) ? "" : t(s.gpu ? "health.no_curve" : "health.no_gpu"));
    // L'avis vient d'une autre mesure que la courbe (processeur, ou au repos).
    const other = !s.learning && !(both && s.part === "gpu" && s.busy);
    say("dust-detail", other ? t("dust.detail", { part: t(`dust.part.${s.part}`), when: t(s.busy ? "dust.busy" : "dust.calm"), before: s.before, now: s.now }) : "");
    $("dust-hint").hidden = !s.due;
    say("dust-last", s.cleaned_at ? t("dust.last", { date: new Date(s.cleaned_at * 1000).toLocaleDateString(lang()) }) : "");
    $("dust-done").hidden = !s.sensor;
  }

  // ---------- les programmes (la liste est dans extras.js, commune avec le PC) ----------
  function startup(s) {
    const n = s.apps.filter((a) => a.enabled).length;
    $("sante-apps").textContent = n ? t("health.apps", { n }) : t("startup.none");
  }

  // ---------- les disques, et Windows qui attend un redémarrage ----------
  async function disks() {
    $("sante-disks").hidden = true;
    if (!modules.has("disks")) return;
    const { disks: list } = await callModule("disks", "list");
    $("sante-disks").hidden = !list.length;
    $("sante-disks-list").replaceChildren(
      ...list.map((d) => {
        const row = el("div", { className: "kv" }, el("dt", { textContent: d.label ? `${d.mount} ${d.label}` : d.mount }), el("dd", { textContent: t("disks.free", { free: formatBytes(d.free) }) }));
        row.classList.toggle("is-full", d.total > 0 && d.free / d.total < 0.1);
        return row;
      }),
    );
  }
  async function reboot() {
    $("sante-reboot").hidden = true;
    if (modules.has("pc-info")) $("sante-reboot").hidden = (await callModule("pc-info", "get")).reboot_pending !== true;
  }

  // ---------- ouvrir, fermer ----------
  let opener = null;
  function open() {
    if (!session || !sheet.hidden) return;
    opener = document.activeElement;
    sheet.hidden = false;
    sheet.scrollTop = 0;
    document.body.classList.add("codex-open", "sante-open");
    for (const part of document.querySelectorAll("body > .top, body > main")) part.inert = true;
    $("sante-close").focus({ preventScroll: true });
    const reads = [disks, reboot];
    if (modules.has("dust")) reads.push(refreshDust);
    if (modules.has("startup")) reads.push(refreshStartup);
    for (const read of reads) read().catch((e) => handleError(e, { quiet: true }));
  }
  function close() {
    if (sheet.hidden) return;
    sheet.hidden = true;
    document.body.classList.remove("codex-open", "sante-open");
    for (const part of document.querySelectorAll("body > .top, body > main")) part.inert = false;
    if (opener?.isConnected && !opener.closest("[hidden]")) opener.focus({ preventScroll: true });
    opener = null;
  }
  $("sante-open").addEventListener("click", open);
  $("sante-close").addEventListener("click", close);
  document.addEventListener("keydown", (e) => e.key === "Escape" && !document.querySelector("dialog[open]") && close());

  /** Verrouillé : rien de ce qui était affiché ne reste. */
  function forget() {
    close();
    for (const id of ["sante-curve", "sante-disks-list"]) $(id).replaceChildren();
    for (const id of ["dust-state", "sante-dust", "sante-apps"]) $(id).textContent = "";
    $("sante-disks").hidden = $("sante-reboot").hidden = true;
  }
  const place = () => ($("x-sante").hidden = !modules.has("dust") && !modules.has("startup"));

  return { moved, dust, startup, open, close, forget, place };
})();
