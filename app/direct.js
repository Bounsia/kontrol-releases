"use strict";
// Kontrol by Bounsia — « Outils du live » : compteur de kills à la main,
// compte à rebours de fin et télécommande du prompteur. LE MÊME FICHIER sert
// au téléphone et au PC. Tout est gardé sur le PC (module Stream), et le
// compte à rebours prévient seulement : il ne coupe jamais le live.
// Aussi : ce qu'on sait de la connexion, dans « Préparer mon live ».

document.addEventListener("DOMContentLoaded", () => {
  const card = $("x-direct");
  if (!card) return;
  const onPhone = Boolean($("tabbar"));
  const BIG = onPhone ? "pill" : "btn";
  const SMALL = onPhone ? "chip-btn" : "btn ghost small";
  const call = (action, args = {}) => callModule("stream", action, args);
  let state = null;
  let endAt = 0;
  let textRev = null; // la version du texte montrée dans la case
  let dirty = false;

  /** Un bouton qui agit, puis montre l'état rendu par le PC. */
  const act = (id, action, args) => $(id).addEventListener("click", (e) => press(e.currentTarget, async () => show(await call(action, args?.() ?? {}))));
  const button = (id, className, key, label) => {
    const b = el("button", { id, type: "button", className, textContent: /^[−+]$/.test(key) ? key : t(key) });
    if (label) b.setAttribute("aria-label", t(label));
    return b;
  };

  /** Les textes arrivent après la page : la carte se dessine à la première lecture. */
  function build() {
    const kills = el("p", { id: "dt-kills", className: "dt-count" });
    kills.setAttribute("aria-live", "polite");
    const speed = el("span", { id: "dt-speed", className: "dt-value" });
    const size = el("span", { id: "dt-size", className: "dt-value" });
    const text = el("textarea", { id: "dt-text", rows: 6, maxLength: 20000 });
    text.setAttribute("aria-label", t("direct.prompt.text"));
    const row = (...nodes) => el("div", { className: "dt-row" }, ...nodes);
    $("direct-body").replaceChildren(
      el("h3", { textContent: t("direct.kills") }),
      row(button("dt-less", `${BIG} ghost dt-step`, "−", "direct.kills.less"), kills, button("dt-more", `${BIG} dt-step`, "+", "direct.kills.more")),
      row(button("dt-new", SMALL, "direct.kills.new"), el("span", { id: "dt-before", className: "detail" }), button("dt-undo", SMALL, "direct.kills.undo")),
      el("h3", { textContent: t("direct.end") }),
      el("p", { id: "dt-end", className: "dt-end", hidden: true }),
      el("div", { id: "dt-end-pick", className: "chips" }, ...[5, 10, 15, 30].map((n) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: t("direct.end.min", { n }) });
        b.addEventListener("click", () => press(b, async () => show(await call("end_start", { minutes: n, text: t("direct.end.file"), over: t("direct.end.over") }))));
        return b;
      })),
      button("dt-end-stop", SMALL, "direct.end.stop"),
      el("p", { className: "detail", textContent: t("direct.end.note") }),
      el("h3", { textContent: t("direct.prompt") }),
      el("p", { id: "dt-empty", className: "detail", textContent: t("direct.prompt.empty") }),
      el("div", { id: "dt-remote" },
        row(button("dt-play", `${BIG} dt-play`, "direct.prompt.play"), ...(typeof window.openPrompter === "function" ? [button("dt-open", SMALL, "direct.prompt.open")] : [])),
        row(button("dt-back", SMALL, "direct.prompt.back"), button("dt-forward", SMALL, "direct.prompt.forward"), button("dt-start", SMALL, "direct.prompt.start")),
        row(button("dt-slower", SMALL, "−", "direct.prompt.slower"), speed, button("dt-faster", SMALL, "+", "direct.prompt.faster")),
        row(button("dt-smaller", SMALL, "−", "direct.prompt.smaller"), size, button("dt-bigger", SMALL, "+", "direct.prompt.bigger")),
      ),
      el("details", { id: "dt-edit", className: "mb-options" }, el("summary", { textContent: t("direct.prompt.text") }), text, button("dt-save", `${BIG} ${onPhone ? "wide" : "small"}`, "direct.prompt.save")),
    );
    act("dt-more", "kills", () => ({ by: 1 }));
    act("dt-less", "kills", () => ({ by: -1 }));
    act("dt-new", "kills_new");
    act("dt-undo", "kills_undo");
    act("dt-end-stop", "end_stop");
    act("dt-play", "prompt_do", () => ({ do: state?.prompt.playing ? "pause" : "play" }));
    for (const what of ["back", "forward", "slower", "faster", "smaller", "bigger", "start"]) act(`dt-${what}`, "prompt_do", () => ({ do: what }));
    $("dt-open")?.addEventListener("click", () => window.openPrompter());
    text.addEventListener("input", () => (dirty = true));
    $("dt-edit").addEventListener("toggle", () => $("dt-edit").open && loadText().catch(quiet));
    $("dt-save").addEventListener("click", (e) =>
      press(e.currentTarget, async () => {
        const r = await call("prompt_save", { text: text.value });
        dirty = false;
        textRev = r.prompt.rev;
        show(r);
        toast(t("direct.prompt.saved"));
      }),
    );
  }

  /** Le texte du PC, sans jamais effacer ce qu'on est en train d'écrire. */
  async function loadText() {
    if (dirty) return;
    const p = await call("prompt");
    if (dirty) return;
    textRev = p.rev;
    $("dt-text").value = p.text ?? "";
  }

  function paintEnd() {
    if (!endAt || !$("dt-end")) return;
    const left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    const over = left === 0;
    $("dt-end").textContent = over ? t("direct.end.now") : t("direct.end.left", { time: left >= 3600 ? Live.hms(left) : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` });
    $("dt-end").classList.toggle("is-over", over);
  }

  function show(s) {
    if (!s?.prompt) return;
    state = s;
    if (!$("dt-kills")) build();
    $("dt-kills").textContent = String(s.kills);
    $("dt-less").disabled = s.kills === 0;
    $("dt-before").textContent = s.kills_before == null ? "" : t("direct.kills.before", { n: s.kills_before });
    $("dt-undo").hidden = s.kills_before == null;
    const next = s.end ? Date.now() + s.end.secs_left * 1000 : 0;
    // Recalé seulement s'il s'écarte : les secondes ne sautent pas.
    if (!next || Math.abs(next - endAt) > 1500) endAt = next;
    $("dt-end").hidden = $("dt-end-stop").hidden = !endAt;
    $("dt-end-pick").hidden = Boolean(endAt);
    paintEnd();
    const p = s.prompt;
    $("dt-empty").hidden = p.has_text;
    $("dt-remote").hidden = !p.has_text;
    $("dt-play").textContent = t(p.playing ? "direct.prompt.pause" : "direct.prompt.play");
    $("dt-speed").textContent = t("direct.prompt.speed", { n: p.speed });
    $("dt-size").textContent = t("direct.prompt.size", { n: p.size });
    if ($("dt-edit").open && !dirty && p.rev !== textRev) loadText().catch(quiet);
  }

  // ---------- la connexion, dans « Préparer mon live » ----------
  let netAt = 0;
  async function connection() {
    const steps = $("prep-steps");
    if (!steps || !modules.has("live-prep") || !steps.closest("section").getClientRects().length || Date.now() - netAt < 30_000) return;
    netAt = Date.now();
    const c = await call("connection");
    if (!c?.verdict) return;
    let line = $("prep-net");
    if (!line) steps.after((line = el("p", { id: "prep-net", className: "detail" })));
    const n = (x) => Math.round(x).toLocaleString(document.documentElement.lang);
    const vars = c.last ? { set: c.set_kbps ? n(c.set_kbps) : "", kbps: n(c.last.kbps), lost: c.last.dropped_pct.toLocaleString(document.documentElement.lang), date: new Date(c.last.at * 1000).toLocaleDateString(document.documentElement.lang, { day: "numeric", month: "long" }) } : {};
    line.textContent = t(`direct.net.${c.verdict === "changed" && !c.set_kbps ? "unknown" : c.verdict}`, vars);
    line.classList.toggle("warn", c.verdict === "risky");
  }

  // PC : le chemin de chaque fichier, à coller dans OBS.
  for (const kind of ["kills", "end"]) {
    $(`${kind}-file-box`)?.querySelector("button").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($(`${kind}-file-box`).querySelector("code").textContent);
        toast(t("stream_setup.pause_file_copied"));
      } catch (e) {
        handleError(e);
      }
    });
  }

  const seen = (node) => document.visibilityState === "visible" && node.getClientRects().length > 0;
  const tick = async () => {
    // Le téléphone verrouillé ne demande rien.
    if (modules.has("stream") && (!onPhone || session)) {
      try {
        if (!card.hidden && seen(card)) show(await call("tools"));
        if (document.visibilityState === "visible") await connection();
      } catch {
        // PC injoignable : le bandeau le dit déjà.
      }
    }
    setTimeout(tick, typeof isEco === "function" && isEco() ? 8000 : 2000);
  };
  setInterval(() => seen(card) && paintEnd(), 1000);
  tick();
});
