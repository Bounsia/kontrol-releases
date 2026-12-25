"use strict";
// Kontrol by Bounsia — « Quelqu'un veut changer les réglages de ton PC » :
// posée ici quand ils sont verrouillés. Accepter demande Face ID ou l'empreinte.
window.kontrolAsk = (() => {
  let id = "";
  /** La question arrive avec les lectures habituelles (demande groupée). */
  function see(got) {
    if (!got || !session) return;
    const box = $("pc-ask");
    if (!got.ask) {
      id = "";
      if (box.open) box.close();
    } else if (got.ask.id !== id) {
      id = got.ask.id;
      haptic();
      if (!box.open) box.showModal();
    }
  }
  async function answer(allow) {
    const mine = id;
    if (allow && !(await confirmFaceId("settings_open"))) return;
    await api("POST", "/api/ask", { id: mine, allow });
    $("pc-ask").close();
    toast(t(allow ? "lock.phone_done" : "lock.phone_refused"));
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("pc-ask-yes").addEventListener("click", (e) => press(e.currentTarget, () => answer(true)));
    $("pc-ask-no").addEventListener("click", (e) => press(e.currentTarget, () => answer(false)));
    $("pc-ask").addEventListener("cancel", (e) => e.preventDefault());
  });
  /** Sur l'écran Live, rien n'est lu par ici : on demande à part. */
  const look = async () => session && see(await api("GET", "/api/ask"));
  /** Les dernières demandes : lues au moment où on ouvre, effacées en se verrouillant. */
  async function log() {
    if (!$("lock-log").open) return $("lock-log-list").replaceChildren();
    if (!session) return ($("lock-log").open = false);
    window.kontrolLockLog($("lock-log-list"), (await api("GET", "/api/ask")).log);
  }
  document.addEventListener("DOMContentLoaded", () => $("lock-log").addEventListener("toggle", () => log().catch((e) => (($("lock-log").open = false), handleError(e)))));
  function close() {
    $("lock-log").open = false;
    $("lock-log-list").replaceChildren();
    if ($("pc-ask").open) $("pc-ask").close();
  }
  return { see, look, close };
})();
