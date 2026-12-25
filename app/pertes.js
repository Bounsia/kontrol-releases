"use strict";
// Kontrol by Bounsia — la courbe des images perdues sur 5 minutes, dans la
// page Live. LE MÊME FICHIER sert au téléphone et au PC. Elle n'est demandée
// que si elle est à l'écran, toutes les 10 secondes ; un moment où personne
// ne regardait reste un trou, jamais un zéro.

const KontrolPertes = (() => {
  const EVERY = 10_000;
  const W = 300;
  const H = 60;
  const AIRING = ["live", "reconnecting"];
  const parts = new WeakMap();
  const pct = (n) => Number(n).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 1 });
  const svg = (tag, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  };
  const ago = (secs) => (secs < 10 ? t("drops.now") : t("drops.ago", { time: [secs >= 60 && `${Math.floor(secs / 60)} min`, secs % 60 && `${secs % 60} s`].filter(Boolean).join(" ") }));

  function build(box) {
    const p = { at: 0, points: [], step: 10 };
    p.value = el("span", { className: "dp-value" });
    p.svg = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img" });
    p.top = el("span");
    p.plot = el("div", { className: "dp-plot" }, p.svg);
    p.axis = el("div", { className: "dp-axis", ariaHidden: "true" }, el("span", { textContent: t("drops.ago", { time: "5 min" }) }), p.top, el("span", { textContent: t("drops.now") }));
    p.empty = el("p", { className: "detail", textContent: t("drops.empty") });
    box.replaceChildren(el("div", { className: "dp-head" }, el("span", { textContent: t("drops.title") }), p.value), p.plot, p.axis, p.empty);
    // Le doigt ou la souris sur la courbe : la valeur de ce moment-là.
    const read = (e) => {
      const r = p.svg.getBoundingClientRect();
      const i = Math.min(p.points.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * p.points.length)));
      const v = p.points[i];
      p.mark?.remove();
      if (v == null) return summary(p);
      p.value.textContent = t("drops.point", { time: ago((p.points.length - 1 - i) * p.step), n: pct(v) });
      const x = ((i + 0.5) * W) / p.points.length;
      p.svg.append((p.mark = svg("line", { x1: x, x2: x, y1: 0, y2: H, class: "dp-mark" })));
    };
    p.plot.addEventListener("pointermove", read);
    p.plot.addEventListener("pointerdown", read);
    p.plot.addEventListener("pointerleave", () => (p.mark?.remove(), summary(p)));
    parts.set(box, p);
    return p;
  }

  function summary(p) {
    const known = p.points.filter((x) => x != null);
    p.value.textContent = known.length ? t("drops.max", { n: pct(Math.max(...known)) }) : "";
  }

  function draw(p, r) {
    p.points = Array.isArray(r?.points) ? r.points : [];
    p.step = r?.step ?? 10;
    const known = p.points.filter((x) => x != null);
    p.empty.hidden = known.length > 1;
    p.plot.hidden = p.axis.hidden = !p.empty.hidden;
    if (!p.empty.hidden) return (p.value.textContent = "");
    // Au moins 5 % de haut : une image perdue ne dessine pas une montagne.
    const top = Math.max(5, Math.ceil(Math.max(...known)));
    const xy = (v, i) => [((i + 0.5) * W) / p.points.length, H - 1 - (Math.min(v, top) / top) * (H - 4)];
    const runs = [];
    p.points.forEach((v, i) => {
      if (v == null) return;
      if (i && p.points[i - 1] != null) runs.at(-1).push(xy(v, i));
      else runs.push([xy(v, i)]);
    });
    p.svg.replaceChildren(
      svg("line", { x1: 0, x2: W, y1: H - 1, y2: H - 1, class: "dp-base" }),
      // Un moment seul, entre deux trous : un petit trait, pour qu'il se voie.
      ...runs.map((r) => svg("polyline", { class: "dp-line", points: (r.length > 1 ? r : [[r[0][0] - 3, r[0][1]], [r[0][0] + 3, r[0][1]]]).map((c) => c.map((n) => n.toFixed(1)).join(",")).join(" ") })),
    );
    p.top.textContent = `0 – ${t("live.page.percent", { n: top })}`;
    summary(p);
    p.svg.setAttribute("aria-label", `${t("drops.title")} : ${p.value.textContent}`);
  }

  async function paint(box, s) {
    if (!box) return;
    box.hidden = !(s?.ready === true && AIRING.includes(s.live));
    if (box.hidden) return;
    const p = parts.get(box) ?? build(box);
    if (Date.now() - p.at < EVERY || document.visibilityState !== "visible" || !box.getClientRects().length) return;
    p.at = Date.now();
    try {
      draw(p, await callModule("stream", "drops"));
    } catch {
      // PC injoignable : le bandeau le dit déjà.
    }
  }

  return { paint };
})();
