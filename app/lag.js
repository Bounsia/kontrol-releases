"use strict";
// Kontrol by Bounsia — « Pourquoi ça lag ? » : quelques mesures, la cause la
// plus probable et quoi faire. Rien n'est fermé ni changé, et quand rien ne
// ressort, on le dit au lieu de deviner. Et la bulle « manette branchée ».

// ---------- pourquoi ça lag ? ----------
/** Les causes possibles, la plus sûre d'abord. `m` : plusieurs mesures de suite. */
function lagCauses(m) {
  const list = (pick) => m.map(pick).filter((n) => typeof n === "number" && Number.isFinite(n));
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const peak = (a) => (a.length ? Math.max(...a) : null);
  const out = [];
  const add = (key, vars = {}) => out.push({ key, vars });
  const nets = m.map((x) => x.net).filter(Boolean);
  const pings = list((x) => x.net?.ping_ms);
  const lost = nets.length - pings.length;
  const down = mean(list((x) => x.net?.down_bps));
  const up = mean(list((x) => x.net?.up_bps));
  const gpu = (k) => (x) => x.gpu?.gpus?.[0]?.[k];
  const heat = peak(list(gpu("temp")));
  const cpuHeat = peak(list((x) => x.sys?.cpu_temp));
  if (nets.length && !pings.length) add("offline");
  else if (nets.length >= 3 && lost / nets.length >= 0.4) add("lost");
  else if (pings.length && (mean(pings) >= 90 || peak(pings) - Math.min(...pings) >= 80)) {
    // Un gros transfert en même temps : c'est sûrement lui.
    if (down >= 3e6) add("download", { n: Math.round((down * 8) / 1e6) });
    else if (up >= 1e6) add("upload", { n: Math.round((up * 8) / 1e6) });
    else add("ping", { n: Math.round(mean(pings)), max: peak(pings) });
  }
  if (heat >= 87) add("gpu_hot", { n: Math.round(heat) });
  if (cpuHeat >= 95) add("cpu_hot", { n: Math.round(cpuHeat) });
  const mem = mean(list((x) => x.sys?.memory_percent));
  if (mem >= 92) {
    const big = m.at(-1).apps?.apps?.reduce((a, b) => (b.memory > (a?.memory ?? 0) ? b : a), null);
    add(big ? "memory_app" : "memory", { n: Math.round(mem), name: big?.name.replace(/\.exe$/i, "") });
  }
  const cpu = mean(list((x) => x.sys?.cpu_percent));
  const top = m.map((x) => x.sys?.cpu_top).filter(Boolean).at(-1);
  if (cpu >= 90) add(top ? "cpu_app" : "cpu", { n: Math.round(cpu), name: top });
  const used = mean(list((x) => (gpu("mem_total_mb")(x) ? gpu("mem_used_mb")(x) / gpu("mem_total_mb")(x) : null)));
  if (used >= 0.95) add("vram");
  // Une carte à fond, c'est normal en jeu : dit en dernier.
  const load = mean(list(gpu("load")));
  if (load >= 97) add("gpu", { n: Math.round(load) });
  return out;
}

/** Le ping comparé à d'habitude ; vide quand le PC n'a pas assez de mesures. */
function lagUsual(ping, usual, first) {
  if (typeof ping !== "number" || typeof usual !== "number") return "";
  const n = Math.round(ping);
  if (n >= usual * 1.5 && n - usual >= 15) return t("lag.usual", { n, usual });
  return first === "ping" ? t("lag.usual_same", { n }) : "";
}

(() => {
  const ROUNDS = 5;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const SOURCES = { sys: ["system-status", "snapshot"], net: ["network", "snapshot"], gpu: ["gpu", "snapshot"], apps: ["tasks", "list"] };
  /** Les diagnostics d'avant, sous la réponse. */
  async function past() {
    const { list = [], usual_ping: usual } = await callModule("system-status", "lag_list");
    $("lag-past").hidden = list.length < 2;
    $("lag-list").replaceChildren(
      ...list.slice(1).map((x) => {
        const when = new Date(x.at * 1000).toLocaleString(document.documentElement.lang, { weekday: "short", hour: "2-digit", minute: "2-digit" });
        const why = x.key === "none" ? t("lag.none") : t(`lag.is.${x.key}`, { n: x.n ?? "", max: x.max ?? "", name: x.name ?? "" });
        return el("li", {}, el("span", { className: "detail", textContent: [when, x.game].filter(Boolean).join(" · ") }), el("span", { textContent: why }));
      }),
    );
    return usual;
  }
  /** Mesure, trouve la cause, la note sur le PC. */
  async function diagnose() {
    const seen = [];
    const on = Object.entries(SOURCES).filter(([, [m]]) => modules.has(m));
    let last;
    for (let i = 0; i < ROUNDS; i++) {
      const got = await Promise.all(on.map(async ([k, [m, a]]) => [k, await callModule(m, a).catch((e) => ((last = e), null))]));
      seen.push(Object.fromEntries(got));
      if (i < ROUNDS - 1) await wait(window.kontrolLagWait ?? 1500);
    }
    if (!seen.some((x) => Object.values(x).some(Boolean))) throw last;
    const [first, ...rest] = lagCauses(seen);
    const pings = seen.map((x) => x.net?.ping_ms).filter((n) => typeof n === "number");
    const usual = await callModule("system-status", "lag_note", { key: first?.key ?? "none", n: first?.vars.n ?? null, max: first?.vars.max ?? null, name: first?.vars.name ?? null }).then(past).catch(() => null);
    return { seen, first, rest, usual: lagUsual(pings.length ? pings.reduce((a, b) => a + b, 0) / pings.length : null, usual, first?.key) };
  }
  async function look() {
    $("lag-box").hidden = false;
    $("lag-head").textContent = t("lag.looking");
    for (const id of ["lag-usual", "lag-do", "lag-miss"]) $(id).textContent = "";
    $("lag-more").replaceChildren();
    $("lag-apps").hidden = true;
    const { seen, first, rest, usual } = await diagnose().catch((e) => {
      $("lag-box").hidden = true;
      throw e;
    });
    $("lag-usual").textContent = usual;
    $("lag-head").textContent = first ? t(`lag.is.${first.key}`, first.vars) : t("lag.none");
    $("lag-do").textContent = t(first ? `lag.do.${first.key}` : "lag.none_do");
    $("lag-more").replaceChildren(...rest.slice(0, 2).map((c) => el("li", { textContent: t(`lag.is.${c.key}`, c.vars) })));
    // Ce qu'on n'a pas pu regarder, pour ne pas laisser croire que tout l'a été.
    const missing = Object.entries(SOURCES).filter(([k, [m]]) => k !== "apps" && !(modules.has(m) && seen.some((x) => x[k]))).map(([, [m]]) => t(`module.${m.replaceAll("-", "_")}.name`));
    $("lag-miss").textContent = missing.length ? t("lag.missing", { list: missing.join(", ") }) : "";
    $("lag-apps").hidden = !(modules.has("tasks") && first && /^(cpu|memory)/.test(first.key));
  }
  /** La même réponse, en grand : lisible de loin, depuis le tableau. */
  async function big() {
    $("lag-big-head").textContent = t("lag.looking");
    for (const id of ["lag-big-usual", "lag-big-do"]) $(id).textContent = "";
    $("lag-big-again").disabled = true;
    if (!$("lag-big").open) $("lag-big").showModal();
    try {
      const { first, usual } = await diagnose();
      $("lag-big-head").textContent = first ? t(`lag.is.${first.key}`, first.vars) : t("lag.none");
      $("lag-big-usual").textContent = usual;
      $("lag-big-do").textContent = t(first ? `lag.do.${first.key}` : "lag.none_do");
    } catch (e) {
      $("lag-big").close();
      throw e;
    } finally {
      $("lag-big-again").disabled = false;
    }
  }
  window.kontrolLagBig = big;
  document.addEventListener("DOMContentLoaded", () => {
    $("lag-big-again").addEventListener("click", (e) => press(e.currentTarget, big));
    $("lag-big-close").addEventListener("click", () => $("lag-big").close());
    $("lag-ask").addEventListener("click", (e) => press(e.currentTarget, look));
    $("lag-clear").addEventListener("click", (e) => press(e.currentTarget, async () => (await callModule("system-status", "lag_clear"), ($("lag-past").hidden = true))));
    $("lag-apps").addEventListener("click", () => {
      window.kontrolTabsGo?.($("x-tasks").dataset.tab);
      $("x-tasks").scrollIntoView({ block: "center" });
    });
  });
})();

// ---------- manette ou casque branché ----------
window.kontrolGears = (() => {
  let before = null;
  const LEVELS = ["empty", "low", "medium", "full"];
  const forget = () => (before = null);
  async function look() {
    if (!window.kontrolGearsOn?.() || !session) return forget();
    const { devices = [] } = await callModule("system-status", "devices");
    // La première lecture sert de point de départ : rien n'est annoncé.
    const fresh = before ? devices.filter((d) => !before.has(d.id)) : [];
    before = new Set(devices.map((d) => d.id));
    for (const d of fresh) {
      const name = d.name ? t("gears.named", { name: d.name }) : t(d.headset ? "gears.headset" : "gears.pad", { n: d.number });
      const power = d.percent != null ? t("gears.percent", { n: d.percent }) : d.wired ? t("gears.wired") : LEVELS[d.level] ? t(`gears.${LEVELS[d.level]}`) : "";
      toast([name, power].filter(Boolean).join(" · "));
    }
  }
  return { look, forget };
})();
