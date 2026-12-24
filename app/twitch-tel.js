// « Compte Twitch » sur le téléphone (onglet Stream) : stats, marqueur et
// titre. Relier le compte se fait sur le PC ; changer le titre demande Face ID.

document.addEventListener("DOMContentLoaded", () => {
  const card = document.getElementById("x-twitch");
  const $t = (id) => document.getElementById(id);
  let filled = false;
  let timer = null;

  const duration = (secs) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
  };
  const say = (text, warn = false) => {
    $t("twt-msg").textContent = text;
    $t("twt-msg").classList.toggle("warn", warn);
  };
  const visible = () => document.visibilityState === "visible" && !card.hidden && card.getClientRects().length > 0;

  async function refresh() {
    if (!visible()) return;
    try {
      if (!filled) {
        const info = await callModule("twitch", "info", {});
        $t("twt-title").value = info.title ?? "";
        filled = true;
      }
      const st = await callModule("twitch", "stats", {});
      $t("twt-stats").textContent = st.live
        ? t("twitch.stats_live", { viewers: st.viewers, peak: st.peak, time: duration(Math.max(0, Date.now() / 1000 - st.since)), followers: st.new_followers ?? 0 })
        : t("twitch.stats_offline", { followers: st.followers ?? "—" });
      const sum = (await callModule("twitch", "summary", {})).summary;
      $t("twt-summary").hidden = !sum?.ended;
      if (sum?.ended) $t("twt-summary").textContent = `${t("twitch.summary")} : ${t("twitch.summary_text", { time: duration(sum.duration), peak: sum.peak, followers: sum.new_followers ?? 0, markers: sum.markers })}`;
    } catch (e) {
      $t("twt-stats").textContent = humanError(e);
    }
  }

  async function run(button, action, args, done) {
    button.disabled = true;
    say("");
    try {
      const out = await callModule("twitch", action, args);
      say(done);
      return out;
    } catch (e) {
      if (e.code !== "faceid.cancelled") say(humanError(e), true);
      return null;
    } finally {
      button.disabled = false;
    }
  }

  $t("twt-clip").addEventListener("click", () => run($t("twt-clip"), "clip", {}, t("twitch.clip_done")));
  $t("twt-marker").addEventListener("click", () => run($t("twt-marker"), "marker", { description: "Kontrol" }, t("twitch.marker_done")));
  $t("twt-save").addEventListener("click", () => run($t("twt-save"), "set_info", { title: $t("twt-title").value }, t("twitch.saved_info")));

  const loop = async () => {
    await refresh();
    timer = setTimeout(loop, 30000);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      clearTimeout(timer);
      loop();
    }
  });
  loop();
});
