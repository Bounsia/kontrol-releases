"use strict";
// Kontrol by Bounsia — « Je m'absente » et « Préviens-moi quand c'est fini » :
// deux veilles demandées d'un appui, une alerte chacune. C'est le PC qui
// veille ; ici, il n'y a que les boutons.
(() => {
  let away = false;
  let watched = null;

  /** L'état donné par le PC avec les alertes. */
  window.kontrolAsked = (info) => {
    away = info?.away === true;
    watched = info?.watch_app ?? null;
    $("watch-away").setAttribute("aria-pressed", String(away));
    $("watch-away").querySelector("span").textContent = t(away ? "away.off" : "away.on");
  };

  /** Le bouton d'un programme, dans la liste des tâches. */
  window.kontrolWatchApp = (name) => {
    if (!modules.has("alerts")) return null;
    const short = name.replace(/\.exe$/i, "");
    const b = el("button", { type: "button", className: "pill ghost small task-watch" });
    const paint = () => {
      const on = watched === name;
      b.textContent = t(on ? "tasks.watching" : "tasks.watch");
      b.setAttribute("aria-pressed", String(on));
      b.setAttribute("aria-label", t("tasks.watch_name", { name: short }));
    };
    b.addEventListener("click", () =>
      press(b, async () => {
        const on = watched !== name;
        // Prévenu avant : ça peut se tromper.
        if (on && !(await confirmSheet("watch_app"))) return;
        watched = (await callModule("alerts", "watch_app", { name: on ? name : null })).watch_app ?? null;
        for (const other of document.querySelectorAll(".task-watch")) other.dispatchEvent(new Event("repaint"));
      }),
    );
    b.addEventListener("repaint", paint);
    paint();
    return b;
  };

  document.addEventListener("DOMContentLoaded", () => {
    $("steam-downloads").addEventListener("click", (e) => press(e.currentTarget, async () => (await callModule("steam", "open_downloads"), toast(t("steam.downloads_open")))));
    $("watch-away").addEventListener("click", () =>
      press($("watch-away"), async () => {
        const on = !away;
        if (on && !(await confirmSheet("away"))) return;
        const r = await callModule("alerts", "away", { on });
        window.kontrolAsked({ away: r.away, watch_app: watched });
        toast(t(on ? "away.started" : "away.stopped"));
      }),
    );
  });
})();
