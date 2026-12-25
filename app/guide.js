"use strict";
// Kontrol by Bounsia — quel téléphone est-ce, et sa mise en route : l'icône sur
// l'écran d'accueil, la liaison, Face ID ou l'empreinte, les alertes. Les étapes
// sont celles du bon téléphone ; « Ce n'est pas mon téléphone » les change.
// Chargé après app.js, dont il reprend les outils. Le choix reste ici.
const KIND_KEY = "kontrol.phonekind";

/** « ios », « android », ou null : on ne sait pas. */
function phoneKind() {
  try {
    const saved = localStorage.getItem(KIND_KEY);
    if (saved === "ios" || saved === "android") return saved;
  } catch {}
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  // Un iPad se présente comme un Mac, mais avec un écran tactile.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return null;
}

/** Un texte qui parle déjà de l'empreinte à côté de Face ID, ou d'Android. */
const BOTH_KINDS = /Android|Face\sID[^.]{0,3}(ou|or|oder|o|of|lub|または|か)\s?[^ .]{0,8}\s?[^ .]{0,8}(empreinte|fingerprint|Fingerabdruck|huella|impronta|vingerafdruk|odcisk|impressão|指紋)/;

/** Sur Android, les textes « clé.android » remplacent ceux qui parlent de Face ID. */
function kindTexts() {
  if (phoneKind() !== "android") return;
  for (const k of Object.keys(strings)) if (k.endsWith(".android")) strings[k.slice(0, -8)] = strings[k];
  // Les fiches du Codex et les menus n'ont pas de seconde version : « Face ID »
  // y est remplacé par des tournures écrites pour chaque langue
  // (« faceid.android_words », une par ligne, la plus longue d'abord). Une
  // phrase ajoutée demain suit donc aussi. Ce qui nomme déjà les deux
  // téléphones ne change pas.
  const words = (strings["faceid.android_words"] ?? "").split("\n").map((l) => l.split("=>")).filter((w) => w.length === 2);
  for (const [k, s] of Object.entries(strings)) {
    if (k === "faceid.android_words" || /\.ios|\.kw/.test(k) || !/Face\sID/.test(s) || BOTH_KINDS.test(s)) continue;
    // Au début d'une phrase, la majuscule reste.
    strings[k] = words.reduce(
      (text, [from, to]) => text.replaceAll(from, (_, at) => (/(^|[.!?]\s|\n)$/.test(text.slice(0, at)) ? to[0].toUpperCase() + to.slice(1) : to)),
      s.replace(/Face\sID/g, "Face ID"),
    );
  }
}

window.kontrolGuide = (() => {
  const SEEN_KEY = "kontrol.guide.seen";
  // Sur iPhone, l'icône se relie à part de Safari : elle vient d'abord.
  const STEPS = { ios: ["icon", "link", "unlock", "alerts"], android: ["link", "unlock", "icon", "alerts"] };
  let install = null; // Android peut proposer lui-même d'installer

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    install = e;
  });

  /** Ce qui est fait pour de bon. Dans le doute, rien n'est coché. */
  async function done(kind) {
    const here = kind === "android" || isStandalone();
    const { permission, local } = await alertsLocal();
    return { icon: isStandalone(), link: here && Boolean(me), unlock: here && Boolean(me?.credentialId), alerts: here && local && permission === "granted" };
  }

  function action(id, ok) {
    if (ok) return null;
    if (id === "icon" && install) {
      return ["guide.install", async () => {
        const ask = install;
        install = null;
        await ask.prompt();
        render();
      }];
    }
    if (id === "link" && !me) return ["pairing.scan", () => ($("guide").close(), $("pair-scan").click())];
    // Dans Safari, l'iPhone n'a pas d'alertes : rien à ouvrir d'ici.
    if (id === "alerts" && session && modules.has("alerts") && (phoneKind() === "android" || isStandalone())) {
      return ["guide.go", () => {
        $("guide").close();
        window.kontrolTabsGo?.("settings");
        setTimeout(() => $("alerts").scrollIntoView({ block: "start" }), 50);
      }];
    }
    return null;
  }

  async function render() {
    const kind = phoneKind();
    $("guide-title").textContent = t(kind ? `guide.title.${kind}` : "guide.which");
    $("guide-ask").hidden = Boolean(kind);
    $("guide-other").hidden = !kind;
    const ok = kind ? await done(kind) : {};
    $("guide-steps").replaceChildren(
      ...(kind ? STEPS[kind] : []).map((id) => {
        const li = el("li", { className: ok[id] ? "done" : "" }, el("strong", { textContent: t(`guide.${id}.${kind}`) }));
        if (ok[id]) li.append(el("span", { className: "guide-ok", textContent: `✓ ${t("guide.done")}` }));
        else li.append(el("p", { className: "detail", textContent: t(`guide.${id}.${kind}_how`) }));
        const todo = action(id, ok[id]);
        if (todo) {
          const b = el("button", { type: "button", className: "pill small", textContent: t(todo[0]) });
          b.addEventListener("click", todo[1]);
          li.append(b);
        }
        return li;
      }),
    );
  }

  async function open() {
    localStorage.setItem(SEEN_KEY, "1");
    await render();
    if (!$("guide").open) $("guide").showModal();
  }

  /** L'autre téléphone : les textes de toute l'appli suivent. */
  async function choose(kind) {
    localStorage.setItem(KIND_KEY, kind);
    if (session || me) await changeLanguage();
    else await loadStrings();
    if (session && modules.has("alerts")) refreshAlerts().catch(() => {});
    await render();
  }

  document.addEventListener("DOMContentLoaded", () => {
    for (const b of document.querySelectorAll("[data-guide]")) b.addEventListener("click", () => open().catch((e) => handleError(e)));
    for (const b of document.querySelectorAll("#guide-ask [data-kind]")) b.addEventListener("click", () => choose(b.dataset.kind).catch((e) => handleError(e)));
    $("guide-other").addEventListener("click", () => choose(phoneKind() === "ios" ? "android" : "ios").catch((e) => handleError(e)));
    $("guide-close").addEventListener("click", () => $("guide").close());
    $("guide").addEventListener("click", (e) => e.target === $("guide") && $("guide").close());

    // Une seule fois, à la deuxième ouverture (la première montre la visite) :
    // il reste une étape, on le dit.
    const entered = window.kontrolEntered;
    window.kontrolEntered = () => {
      const again = localStorage.getItem("kontrol.tour.phone");
      entered?.();
      const kind = phoneKind();
      if (!again || !kind || localStorage.getItem(SEEN_KEY) || document.body.classList.contains("simple")) return;
      done(kind).then((ok) => {
        // Android dans son navigateur : l'icône est peut-être déjà posée.
        const left = STEPS[kind].filter((id) => !ok[id] && !(id === "icon" && kind === "android") && !(id === "alerts" && !modules.has("alerts")));
        if (!left.length || !session) return;
        localStorage.setItem(SEEN_KEY, "1");
        toast(t("guide.left"), { duration: 10000, action: { label: t("pending.see"), run: () => open() } });
      }).catch(() => {});
    };
  }, { once: true });

  return { open, kind: phoneKind };
})();
