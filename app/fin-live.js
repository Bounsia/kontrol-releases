"use strict";
// Kontrol by Bounsia — « Fin du live » : une question, puis Kontrol coupe le
// live (Face ID ou l'empreinte, comme toujours), remet les fenêtres du PC,
// éteint les lumières si on l'a coché, et montre le résumé.
(() => {
  const LIGHTS = "kontrol.livend.lights";
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let recap = ""; // le texte pour Discord : copié d'un appui, jamais envoyé
  /** Ce qui suit la coupure n'a pas le droit de la faire échouer. */
  const soft = (work) => work().catch(() => null);

  /** Attend que le logiciel dise « hors ligne », 20 secondes au plus. */
  async function stopped() {
    for (let i = 0; i < 10; i++) {
      const s = await soft(() => callModule("stream", "status"));
      if (s?.ready && s.live === "offline") return true;
      await wait(window.kontrolLiveEndWait ?? 2000);
    }
    return false;
  }

  async function end() {
    // Le jeu et les moments forts de ce live : lus avant de couper.
    const [before, live] = (await Promise.all(["status", "recap"].map((a) => soft(() => callModule("stream", a))))).map((x) => x ?? {});
    const r = await callModule("stream", "toggle_stream", { want: "stop" });
    $("livend").close();
    if (r?.done === false) return toast(t("live.toggle_unchanged"));
    const off = await stopped();
    // Pas coupé pour de bon : on ne touche ni aux fenêtres ni aux lumières.
    if (!off) return toast(t("livend.still"), { error: true });
    if (modules.has("live-prep")) await soft(() => callModule("live-prep", "restore_desk"));
    if (modules.has("rgb") && $("livend-lights").checked) await soft(() => callModule("rgb", "off"));
    const tw = modules.has("twitch") ? (await soft(() => callModule("twitch", "summary", {})))?.summary : null;
    // Un clip enregistré juste avant la fin compte aussi : recompté maintenant.
    const clips = live.since ? ((await soft(() => callModule("stream", "recap", { since: live.since })))?.clips ?? 0) : 0;
    const marks = live.moments?.length ?? before.moments;
    const lines = [
      before.live_secs ? t("livend.time", { time: Live.hms(before.live_secs) }) : "",
      tw?.peak ? t("lives.peak", { n: tw.peak }) : "",
      tw?.new_followers ? t("livend.followers", { n: tw.new_followers }) : "",
      marks ? t("lives.moments", { n: marks }) : "",
    ].filter(Boolean);
    $("livend-sum").replaceChildren(...lines.map((x) => el("li", { textContent: x })));
    $("livend-clips").hidden = !clips;
    $("livend-clips").textContent = clips === 1 ? t("livend.clip_one") : t("livend.clips", { n: clips });
    recap = [
      t("livend.done"),
      live.game ? t("livend.game", { game: live.game }) : "",
      before.live_secs ? t("livend.time", { time: Live.hms(before.live_secs) }) : "",
      tw?.peak ? t("livend.peak", { n: tw.peak }) : "",
      live.moments?.length ? t("livend.at", { list: live.moments.map((s) => Live.hms(s)).join(", ") }) : "",
    ].filter(Boolean).join("\n");
    $("livend-done").showModal();
    refreshStream().catch(() => {});
  }

  window.kontrolLiveEnd = (live) => ($("livend-open").hidden = !live);
  document.addEventListener("DOMContentLoaded", () => {
    $("livend-open").addEventListener("click", () => {
      $("livend-lights-row").hidden = !modules.has("rgb");
      $("livend-raid").hidden = !modules.has("twitch");
      $("livend-lights").checked = localStorage.getItem(LIGHTS) === "1";
      $("livend").showModal();
    });
    $("livend-lights").addEventListener("change", (e) => localStorage.setItem(LIGHTS, e.target.checked ? "1" : "0"));
    $("livend-raid").addEventListener("click", () => ($("livend").close(), window.kontrolRaid?.()));
    $("livend-no").addEventListener("click", () => $("livend").close());
    $("livend-yes").addEventListener("click", (e) => press(e.currentTarget, end));
    $("livend-copy").addEventListener("click", (e) => press(e.currentTarget, async () => (await navigator.clipboard.writeText(recap), toast(t("lives.copied")))));
    $("livend-clips").addEventListener("click", () => {
      $("livend-done").close();
      const box = $("clips-box");
      window.kontrolTabsGo?.(box.closest("[data-tab]").dataset.tab);
      box.open = true;
      box.scrollIntoView({ block: "start" });
    });
    $("livend-close").addEventListener("click", () => $("livend-done").close());
  });
})();
