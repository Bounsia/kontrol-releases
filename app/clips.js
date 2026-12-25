"use strict";
// Kontrol by Bounsia — « Mes clips » : ceux faits avec le bouton Clip. On
// choisit le début, la fin et la partie de l'image à garder sur quelques
// images ; le PC fait la copie et l'envoie. L'original ne change jamais.
(() => {
  const ZONES = ["left", "center", "right", "wide"];
  const DAYS = [7, 30, 90, 0];
  const LEAST = 1; // une seconde au moins
  let seen = null; // la dernière copie annoncée
  let timer = null;
  let only = ""; // le jeu choisi
  let mine = false; // une copie lancée d'ici : suivie même carte fermée
  let work = null; // le clip ouvert : { id, secs, width, height, frames, zone }

  const time = (at) => new Date(at * 1000).toLocaleString(document.documentElement.lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const button = (key, name, act, className = "pill small ghost") => {
    const b = el("button", { type: "button", className, textContent: t(key) });
    b.setAttribute("aria-label", `${t(key)} : ${name}`);
    b.addEventListener("click", () => press(b, act));
    return b;
  };

  /** Un nom pour ce clip ; `null` : annulé. */
  function askName(now) {
    const box = $("clip-name-ask");
    $("clip-label").value = now;
    box.returnValue = "";
    box.showModal();
    $("clip-label").focus();
    return new Promise((ok) => box.addEventListener("close", () => ok(box.returnValue === "yes" ? $("clip-label").value.trim() : null), { once: true }));
  }

  function row(c) {
    const when = c.label || time(c.at);
    const life = c.copy ? t("clips.copy_tag") : c.leaves === null ? "" : c.leaves <= 1 ? t("clips.tomorrow") : t("clips.leaves", { n: c.leaves });
    const text = el("div", { className: "text" }, el("strong", { textContent: when }), el("span", { className: "detail", textContent: [c.label ? time(c.at) : "", c.game, c.name, sizeText(c.size), life].filter(Boolean).join(" · ") }));
    const actions = el("div", { className: "chips" });
    if (!c.copy) {
      actions.append(button("clips.tiktok", when, () => open(c), "pill small"));
      const keep = button("clips.keep", when, async () => render(await callModule("stream", "clip_keep", { id: c.id, keep: !c.keep })), "chip-btn");
      keep.setAttribute("aria-pressed", String(c.keep));
      actions.append(keep, button("clips.rename", when, async () => {
        const name = await askName(c.label);
        if (name !== null) render(await callModule("stream", "clip_name", { id: c.id, name }));
      }));
    }
    actions.append(
      button("clips.send", when, async () => (await callModule("stream", "clip_send", { id: c.id }), toast(t("clips.sent")))),
      button("clips.delete", when, async () => {
        if (await confirmSheet("clip_delete", { name: c.name })) render(await callModule("stream", "clip_delete", { id: c.id }));
      }),
    );
    return el("li", {}, text, actions);
  }

  function render({ clips = [], used = 0, days = null, job = null } = {}) {
    $("clips-used").textContent = clips.length ? t("clips.used", { size: sizeText(used) }) : "";
    $("clips-empty").hidden = clips.length > 0;
    // Par jeu : proposé seulement quand il y en a au moins deux.
    const games = [...new Set(clips.map((c) => c.game).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (!games.includes(only)) only = "";
    $("clips-games").replaceChildren(
      ...(games.length > 1 ? ["", ...games] : []).map((g) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: g || t("clips.all") });
        b.setAttribute("aria-pressed", String(g === only));
        b.addEventListener("click", () => ((only = g), render({ clips, used, days, job })));
        return b;
      }),
    );
    $("clips-list").replaceChildren(...clips.filter((c) => !only || c.game === only).map(row));
    $("clips-days").replaceChildren(
      ...DAYS.map((n) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: n ? t("clips.days", { n }) : t("clips.never") });
        b.setAttribute("aria-pressed", String(days === n));
        b.addEventListener("click", () => press(b, async () => render(await callModule("stream", "clip_days", { days: n }))));
        return b;
      }),
    );
    const busy = job?.state === "waiting" || job?.state === "working";
    if (!busy) mine = false;
    window.kontrolTask?.("clip", busy ? job : null);
    const text = { waiting: "clips.waiting", working: "clips.working", done: "clips.done", failed: job?.message_key }[job?.state];
    // Une copie finie avant d'ouvrir la page n'est plus une nouvelle.
    const show = busy || (text && seen === job?.n);
    if (busy) seen = job.n;
    $("clips-job").hidden = !show;
    if (show) $("clips-job-msg").textContent = t(text);
    $("clips-cancel").hidden = job?.state !== "waiting";
    clearTimeout(timer);
    if (busy) timer = setTimeout(() => load().catch(() => {}), job.state === "waiting" ? 15000 : 2500);
  }
  const load = async () => ($("clips-box").open || mine) && session && !document.hidden && render(await callModule("stream", "clips"));

  window.kontrolClipsFollow = () => {
    mine = true;
    load().catch(() => {});
  };

  // ---------- couper et recadrer ----------
  function paint(moved) {
    const [a, b] = [$("clip-start"), $("clip-end")];
    // Les deux poignées ne se croisent pas.
    if (b.value - a.value < LEAST) moved === b ? (b.value = Math.min(work.secs, +a.value + LEAST)) : (a.value = Math.max(0, b.value - LEAST));
    if (b.value - a.value < LEAST) b.value = +a.value + LEAST;
    const at = (v) => `${(100 * v) / work.secs}%`;
    $("clip-trim").style.setProperty("--from", at(a.value));
    $("clip-trim").style.setProperty("--to", at(b.value));
    const long = (b.value - a.value).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
    $("clip-length").textContent = t("clips.length", { n: long });
    for (const r of [a, b]) r.setAttribute("aria-valuetext", t("clips.length", { n: (+r.value).toLocaleString(document.documentElement.lang) }));
    const shown = moved ?? a;
    const n = work.frames.length;
    $("clip-img").src = work.frames[Math.min(n - 1, Math.floor((shown.value / work.secs) * n))];
    // La partie gardée, 9:16, posée sur l'image.
    const part = Math.min(1, (work.height * 9) / 16 / work.width);
    const w = $("clip-window");
    w.hidden = work.zone === "wide" || part === 1;
    w.style.width = `${part * 100}%`;
    w.style.left = `${{ left: 0, center: (1 - part) * 50, right: (1 - part) * 100 }[work.zone] ?? 0}%`;
    for (const z of $("clip-zones").children) z.setAttribute("aria-pressed", String(z.dataset.zone === work.zone));
  }
  async function open(c) {
    $("clip-name").textContent = c.label || time(c.at);
    $("clip-mute").checked = false;
    $("clip-wait").hidden = false;
    $("clip-work").hidden = true;
    $("clip-go").disabled = true;
    $("clip-sheet").showModal();
    work = null;
    try {
      const got = await callModule("stream", "clip_frames", { id: c.id, count: 8 });
      if (!$("clip-sheet").open) return;
      work = { id: c.id, zone: "center", ...got };
    } catch (e) {
      $("clip-sheet").close();
      throw e;
    }
    for (const [id, value] of [["clip-start", 0], ["clip-end", work.secs]]) {
      $(id).max = work.secs;
      $(id).value = value;
    }
    $("clip-strip").replaceChildren(...work.frames.map((src) => el("img", { src, alt: "" })));
    $("clip-zones").replaceChildren(
      ...ZONES.map((zone) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: t(`clips.zone.${zone}`) });
        b.dataset.zone = zone;
        b.addEventListener("click", () => ((work.zone = zone), paint()));
        return b;
      }),
    );
    $("clip-wait").hidden = true;
    $("clip-work").hidden = false;
    $("clip-go").disabled = false;
    paint();
  }
  async function make() {
    const next = await callModule("stream", "clip_make", { id: work.id, start: +$("clip-start").value, end: +$("clip-end").value, zone: work.zone, mute: $("clip-mute").checked });
    $("clip-sheet").close();
    render(next);
    $("clips-job").scrollIntoView({ block: "center" });
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("clips-box").addEventListener("toggle", () => load().catch((e) => toast(humanError(e), { error: true })));
    document.addEventListener("visibilitychange", () => load().catch(() => {}));
    $("clips-cancel").addEventListener("click", (e) => press(e.currentTarget, async () => (await callModule("stream", "clip_cancel"), load())));
    $("clip-label-no").addEventListener("click", () => $("clip-name-ask").close());
    $("clip-no").addEventListener("click", () => $("clip-sheet").close());
    $("clip-go").addEventListener("click", (e) => press(e.currentTarget, make));
    for (const id of ["clip-start", "clip-end"]) $(id).addEventListener("input", (e) => paint(e.currentTarget));
  });
})();
