// Service worker de Kontrol : reçoit les notifications du PC (Web Push) et
// les affiche. Quand le PC ne répond pas du tout à l'ouverture de Kontrol
// (Tailscale coupé sur le téléphone, PC éteint), il montre une page Kontrol
// qui dit quoi faire, à la place de l'erreur du navigateur. Il ne met en
// cache que la page « À la maison », et ne contacte aucun autre serveur.
"use strict";

// Une nouvelle version prend la main tout de suite (sinon l'ancienne,
// sans page hors ligne, resterait jusqu'à la fermeture de Kontrol).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const OFFLINE_TEXT = {
  fr: {
    title: "Kontrol n'arrive pas à joindre ton PC",
    tailscale: "Ouvre l'appli Tailscale sur ce téléphone et vérifie qu'elle est connectée. C'est la cause la plus fréquente.",
    pc: "Vérifie aussi que ton PC est allumé, pas en veille, avec Kontrol ouvert.",
    retry: "Réessayer",
  },
  en: {
    title: "Kontrol can't reach your PC",
    tailscale: "Open the Tailscale app on this phone and make sure it's connected. That's the most common cause.",
    pc: "Also make sure your PC is on, not asleep, with Kontrol open.",
    retry: "Try again",
  },
  es: {
    title: "Kontrol no logra conectar con tu PC",
    tailscale: "Abre la app Tailscale en este móvil y comprueba que está conectada. Es la causa más frecuente.",
    pc: "Comprueba también que tu PC está encendido, sin suspender y con Kontrol abierto.",
    retry: "Reintentar",
  },
  de: {
    title: "Kontrol erreicht deinen PC nicht",
    tailscale: "Öffne die Tailscale-App auf diesem Handy und prüfe, ob sie verbunden ist. Das ist die häufigste Ursache.",
    pc: "Prüfe auch, ob dein PC an ist, nicht im Ruhezustand, und Kontrol geöffnet ist.",
    retry: "Erneut versuchen",
  },
  it: {
    title: "Kontrol non riesce a raggiungere il tuo PC",
    tailscale: "Apri l'app Tailscale su questo telefono e controlla che sia connessa. È la causa più frequente.",
    pc: "Controlla anche che il PC sia acceso, non in sospensione, con Kontrol aperto.",
    retry: "Riprova",
  },
  pt: {
    title: "O Kontrol não consegue chegar ao teu PC",
    tailscale: "Abre a app Tailscale neste telemóvel e confirma que está ligada. É a causa mais frequente.",
    pc: "Confirma também que o PC está ligado, sem estar suspenso, com o Kontrol aberto.",
    retry: "Tentar de novo",
  },
  nl: {
    title: "Kontrol kan je pc niet bereiken",
    tailscale: "Open de Tailscale-app op deze telefoon en kijk of die verbonden is. Dat is de meest voorkomende oorzaak.",
    pc: "Kijk ook of je pc aan staat, niet in slaapstand, met Kontrol geopend.",
    retry: "Opnieuw proberen",
  },
  pl: {
    title: "Kontrol nie może połączyć się z komputerem",
    tailscale: "Otwórz aplikację Tailscale na tym telefonie i sprawdź, czy jest połączona. To najczęstsza przyczyna.",
    pc: "Sprawdź też, czy komputer jest włączony, nie jest uśpiony i czy Kontrol jest otwarty.",
    retry: "Spróbuj ponownie",
  },
  ja: {
    title: "KontrolがPCに接続できません",
    tailscale: "このスマホでTailscaleアプリを開き、接続されているか確認してください。一番多い原因です。",
    pc: "PCの電源が入っていて、スリープ中ではなく、Kontrolが開いていることも確認してください。",
    retry: "再試行",
  },
};

/** La page montrée quand le PC ne répond pas : rien d'autre que du texte fixe. */
function offlinePage(language) {
  const wanted = String(language || "").toLowerCase().slice(0, 2);
  const lang = Object.hasOwn(OFFLINE_TEXT, wanted) ? wanted : "en";
  const t = OFFLINE_TEXT[lang];
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light"><title>Kontrol</title><style>
:root{--bg:#0b1530;--card:#13224a;--text:#eef2fb;--muted:#9fb0d6;--accent:#3d7bff;--warn:#ffc857}
@media (prefers-color-scheme: light){:root{--bg:#f3f6fc;--card:#fff;--text:#0b1530;--muted:#4a5a80;--accent:#2457d6;--warn:#9a6a00}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--text);
font:1rem/1.45 -apple-system,system-ui,"Segoe UI",sans-serif;padding:env(safe-area-inset-top) 1.25rem env(safe-area-inset-bottom)}
main{background:var(--card);border-radius:1.25rem;padding:1.5rem;max-width:26rem}
h1{font-size:1.25rem;margin:0 0 1rem}p{margin:0 0 .9rem}.first{border-left:.25rem solid var(--warn);padding-left:.75rem}
.muted{color:var(--muted)}a{display:block;text-align:center;background:var(--accent);color:#fff;text-decoration:none;
border-radius:999px;padding:.85rem;font-weight:600;margin-top:1.25rem}
</style></head><body><main><h1>${t.title}</h1><p class="first">${t.tailscale}</p>
<p class="muted">${t.pc}</p><a href="/">${t.retry}</a></main></body></html>`;
  return new Response(html, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
    },
  });
}

// « À la maison », la page vient du web et non du PC : une copie est gardée
// pour que Kontrol s'ouvre aussi quand la box n'a plus internet.
const AT_HOME = self.location.hostname.endsWith(".github.io");
async function pageOf(request) {
  const cache = await caches.open("kontrol-page");
  try {
    const fresh = await fetch(request, { cache: "no-cache" });
    if (fresh.ok) await cache.put(request, fresh.clone());
    return fresh;
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
  }
}

// Seule l'ouverture d'une page passe par ici, et seulement si le réseau
// échoue complètement : une réponse du PC (même une erreur) est gardée.
self.addEventListener("fetch", (event) => {
  if (AT_HOME) {
    // Seulement la page elle-même : les demandes au PC n'existent pas ici.
    const url = new URL(event.request.url);
    if (event.request.method === "GET" && url.origin === self.location.origin && !url.pathname.includes("/api/")) event.respondWith(pageOf(event.request));
    return;
  }
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => offlinePage(self.navigator.language)));
});

// Le PC envoie { title, body, kind, at } ; tout le reste est ignoré.
function readPayload(event) {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }
  if (!data || typeof data !== "object") data = {};
  const text = (v, fallback) => (typeof v === "string" && v ? v : fallback);
  return {
    title: text(data.title, "Kontrol"),
    body: text(data.body, ""),
    kind: text(data.kind, "kontrol"),
    at: typeof data.at === "number" && Number.isFinite(data.at) ? String(data.at) : "",
  };
}

// Deux alertes du même type ne s'écrasent pas : l'heure les distingue.
function tagOf(n) {
  // Un accès suspect compte à chaque fois ; les autres se regroupent par type.
  return n.kind === "suspect" && n.at ? n.kind + "-" + n.at : n.kind;
}

self.addEventListener("push", (event) => {
  const n = readPayload(event);
  const tag = tagOf(n);
  // Celle du même type encore à l'écran : on la remplace et on compte.
  const before = self.registration.getNotifications ? self.registration.getNotifications({ tag }).catch(() => []) : Promise.resolve([]);
  event.waitUntil(
    before.then((list) => {
      const times = ((list[0] && list[0].data && list[0].data.times) || (list.length ? 1 : 0)) + 1;
      return self.registration.showNotification(times > 1 ? n.title + " (×" + times + ")" : n.title, {
        body: n.body,
        tag,
        renotify: true,
        data: { times },
        icon: "icons/icon-192.png",
      });
    })
  );
});

// Toucher la notification : ramène Kontrol au premier plan, ou l'ouvre.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // L'étiquette commence par le type d'alerte : il dit quelle carte ouvrir.
  const kind = (String(event.notification.tag || "").match(/^[a-z_]{1,30}/) || [""])[0];
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const scope = self.registration.scope;
      for (const client of list) {
        if (client.url.startsWith(scope) && "focus" in client) {
          client.postMessage({ alerte: kind });
          return client.focus();
        }
      }
      return self.clients.openWindow(kind ? `./#alerte=${kind}` : "./");
    })
  );
});
