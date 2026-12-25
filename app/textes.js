// Textes tout prêts (« Mon Discord ») et cinq derniers échanges : la même
// boîte sur le PC et le téléphone, dans la carte du presse-papiers. Un appui
// met le texte dans le presse-papiers du PC ; rien n'est collé tout seul.

document.addEventListener("DOMContentLoaded", () => {
  const box = document.getElementById("texts-box");
  if (!box) return;
  const onPhone = Boolean(document.getElementById("tabbar"));
  const call = (action, args = {}) => callModule("clipboard", action, args);
  const make = Commun.make;
  const SMALL = onPhone ? "chip-btn" : "btn ghost small";
  let shown = "";
  let form = null;

  const sent = (name) => toast(t("texts.ready_done", { name }));

  function render(r) {
    const key = JSON.stringify(r);
    if (key === shown || form) return;
    shown = key;
    const list = make("div", { className: "texts-list" });
    for (const x of r.texts ?? []) {
      const b = make("button", { type: "button", className: SMALL, textContent: x.name, title: x.text });
      b.addEventListener("click", () => press(b, async () => (await call("text_use", { id: x.id }), sent(x.name))));
      Commun.longPress(b, (at) => readyMenu(at, x));
      list.append(b);
    }
    const add = make("button", { type: "button", className: `${SMALL} texts-add`, textContent: t("texts.add") });
    add.disabled = (r.texts?.length ?? 0) >= (r.max ?? 20);
    add.addEventListener("click", () => edit(null));
    list.append(add);
    const title = make("p", { className: "texts-title", textContent: t("texts.title") });
    const hint = make("p", { className: "detail", textContent: t(onPhone ? "texts.hint_phone" : "texts.hint_pc") });
    box.replaceChildren(...(onPhone ? [title] : []), hint, list);
    if (!r.recent?.length) return;
    const recent = make("ul", { className: "texts-recent" });
    for (const x of r.recent) {
      const b = make("button", { type: "button", textContent: x.preview });
      b.addEventListener("click", () => recentMenu(b, x));
      const li = make("li");
      li.append(b);
      recent.append(li);
    }
    const clear = make("button", { type: "button", className: "link link-btn", textContent: t("texts.recent_clear") });
    clear.addEventListener("click", () => press(clear, async () => render(await call("recent_clear"))));
    box.append(make("p", { className: "texts-title", textContent: t("texts.recent") }), recent, clear);
  }

  function readyMenu(at, x) {
    Commun.openMenu(at, [
      { label: t("texts.edit"), icon: "cog", run: () => edit(x) },
      onPhone && { label: t("texts.copy_here"), icon: "file", run: () => navigator.clipboard?.writeText(x.text).then(() => toast(t("clipboard.copied")), () => {}) },
      { label: t("texts.remove"), icon: "archive", danger: true, run: () => call("text_remove", { id: x.id }).then(render, handleError) },
    ].filter(Boolean), x.name);
  }

  function recentMenu(from, x) {
    const full = () => call("recent_get", { id: x.id }).then((r) => r.text);
    Commun.openMenu(from, [
      { label: t("texts.to_pc"), icon: "file", run: () => call("recent_use", { id: x.id }).then(() => toast(t("clipboard.sent")), handleError) },
      onPhone && { label: t("texts.copy_here"), icon: "file", run: () => copyFromPc(full()).then((ok) => ok && toast(t("clipboard.copied")), handleError) },
      x.link && { label: t("clipboard.open"), icon: "launch", run: () => full().then((url) => call("open_link", { url })).then(() => toast(t("clipboard.opened")), handleError) },
    ].filter(Boolean), x.preview.slice(0, 40));
  }

  /** Ajouter ou modifier : un nom, un texte, et le rappel sur les mots de passe. */
  function edit(x) {
    form?.remove();
    form = make("form", { className: "texts-form" });
    const name = make("input", { type: "text", className: "text", maxLength: 32, value: x?.name ?? "", placeholder: t("texts.name") });
    name.setAttribute("aria-label", t("texts.name"));
    const text = make("textarea", { className: "text", rows: 3, maxLength: 2000, value: x?.text ?? "", placeholder: t("texts.text") });
    text.setAttribute("aria-label", t("texts.text"));
    const save = make("button", { type: "submit", className: onPhone ? "pill" : "btn small", textContent: t("launcher.save") });
    const cancel = make("button", { type: "button", className: onPhone ? "pill ghost" : "btn ghost small", textContent: t("pending.cancel") });
    const close = () => {
      form?.remove();
      form = null;
      shown = "";
    };
    cancel.addEventListener("click", close);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      press(save, async () => {
        const r = await call("text_save", { ...(x ? { id: x.id } : {}), name: name.value, text: text.value });
        close();
        render(r);
      });
    });
    form.append(name, text, make("p", { className: "detail", textContent: t("texts.no_password") }), save, cancel);
    box.append(form);
    name.focus();
  }

  const visible = () => document.visibilityState === "visible" && box.getClientRects().length > 0;
  const tick = async () => {
    if (visible() && !form) {
      try {
        render(await call("texts"));
      } catch {
        // PC plus ancien, module éteint ou injoignable : la carte le dit ailleurs.
      }
    }
    setTimeout(tick, typeof isEco === "function" && isEco() ? 15_000 : 5000);
  };
  tick();
});
