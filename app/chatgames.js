// Jeux du chat (sondage, file d'attente, subathon) : la carte, le même
// fichier sur le PC et le téléphone. Chaque page donne sa façon de lire
// (`read`) et d'agir (`call`) ; tout se passe dans la Méga Box du PC.

const ChatGames = (() => {
  const LOGOS = { twitch: "mb-twitch", kick: "mb-kick" };
  let ui = null;
  let opts = null;
  let timer = null;
  let shape = "";

  function make(tag, props = {}, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids.filter((k) => k != null));
    return node;
  }
  const btn = (key, onClick, cls = "btn small") => {
    const b = make("button", { type: "button", className: cls, textContent: t(key) });
    b.addEventListener("click", () => act(b, onClick));
    return b;
  };
  const clock = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  async function act(button, run) {
    button.disabled = true;
    ui.msg.textContent = "";
    try {
      const out = await run();
      if (out?.games) render(out.games);
      if (out?.user) ui.msg.textContent = t("games.queue.called", { user: out.user });
    } catch (e) {
      ui.msg.textContent = humanError(e);
    } finally {
      button.disabled = false;
    }
  }

  function build(box) {
    const call = (action, args = {}) => opts.call(action, args);
    // Sondage
    const question = make("input", { type: "text", className: "text", maxLength: 80, placeholder: t("games.poll.question") });
    const choices = [1, 2, 3, 4, 5].map((n) => make("input", { type: "text", className: "text cg-choice", maxLength: 40, placeholder: t("games.poll.choice", { n }) }));
    const pollForm = make("div", { className: "cg-form" }, question, ...choices,
      btn("games.poll.start", () => call("poll_start", { question: question.value, options: choices.map((c) => c.value).filter((v) => v.trim()) })));
    const pollView = make("div", { className: "cg-poll", hidden: true });
    const pollClose = btn("games.poll.close", () => call("poll_close"), "btn ghost small");
    const pollClear = btn("games.poll.clear", () => call("poll_clear"), "btn ghost small");
    const pollBtns = make("div", { className: "row", hidden: true }, pollClose, pollClear);
    // File d'attente
    const queueToggle = btn("games.queue.open", () => call("queue_open", { open: !ui.queueOpen }));
    const queueNext = btn("games.queue.next", () => call("queue_next"), "btn ghost small");
    const queueClear = btn("games.queue.clear", () => call("queue_clear"), "btn ghost small");
    const queueList = make("ol", { className: "cg-queue" });
    const queueEmpty = make("p", { className: "detail", textContent: t("games.queue.empty") });
    // Subathon
    const minutes = make("input", { type: "number", className: "text cg-num", min: 1, max: 10080, value: 120 });
    const perSub = make("input", { type: "number", className: "text cg-num", min: 0, max: 60, value: 5 });
    const subForm = make("div", { className: "cg-form" },
      make("label", { className: "cg-inline" }, make("span", { textContent: t("games.sub.minutes") }), minutes),
      make("label", { className: "cg-inline" }, make("span", { textContent: t("games.sub.per_sub") }), perSub),
      btn("games.sub.start", () => call("subathon_start", { minutes: Number(minutes.value), per_sub: Number(perSub.value) })));
    const subTime = make("p", { className: "cg-time" });
    const subInfo = make("p", { className: "detail" });
    const subPause = btn("games.sub.pause", () => call("subathon_pause"), "btn ghost small");
    const subView = make("div", { hidden: true }, subTime, subInfo,
      make("div", { className: "row" },
        btn("games.sub.add5", () => call("subathon_add", { minutes: 5 }), "btn ghost small"),
        btn("games.sub.add15", () => call("subathon_add", { minutes: 15 }), "btn ghost small"),
        btn("games.sub.remove5", () => call("subathon_add", { minutes: -5 }), "btn ghost small"),
        subPause,
        btn("games.sub.stop", () => call("subathon_stop"), "btn ghost small danger")));
    // Générique de fin
    const credInfo = make("p", { className: "detail" });
    const credTop = make("p", { className: "detail" });
    const titles = () => Object.fromEntries(["raids", "subs", "gifters", "chatters", "thanks"].map((k) => [k, t(`games.credits.${k}`)]));
    const credWrite = btn("games.credits.write", async () => {
      const out = await call("credits_write", { titles: titles() });
      ui.msg.textContent = out?.text ? t("games.credits.written") : t("games.credits.nothing");
      return { games: out?.games };
    });
    const credClear = btn("games.credits.clear", () => call("credits_clear"), "btn ghost small");
    const msg = make("p", { className: "detail", role: "status" });
    box.replaceChildren(
      make("h3", { className: "cg-title", textContent: t("games.poll.title") }), make("p", { className: "detail", textContent: t("games.poll.hint") }), pollForm, pollView, pollBtns,
      make("h3", { className: "cg-title", textContent: t("games.queue.title") }), make("p", { className: "detail", textContent: t("games.queue.hint") }),
      make("div", { className: "row" }, queueToggle, queueNext, queueClear), queueEmpty, queueList,
      make("h3", { className: "cg-title", textContent: t("games.sub.title") }), make("p", { className: "detail", textContent: t("games.sub.hint") }), subForm, subView,
      make("h3", { className: "cg-title", textContent: t("games.credits.title") }), make("p", { className: "detail", textContent: t("games.credits.hint") }),
      credInfo, credTop, make("div", { className: "row" }, credWrite, credClear),
      msg,
    );
    return { credInfo, credTop, pollForm, pollView, pollBtns, pollClose, queueToggle, queueNext, queueClear, queueList, queueEmpty, subForm, subView, subTime, subInfo, subPause, msg, queueOpen: false };
  }

  function render(g) {
    if (!opts || !g) return;
    // Construit au premier affichage : les textes sont chargés à ce moment-là.
    if (!ui) ui = build(opts.box);
    const poll = g.poll;
    ui.pollForm.hidden = !!poll;
    ui.pollView.hidden = !poll;
    ui.pollBtns.hidden = !poll;
    if (!poll) shape = "";
    if (poll) {
      ui.pollClose.hidden = !poll.open;
      const total = poll.total || 0;
      const rows = poll.options.map((o, i) => {
        const pct = total ? Math.round((o.votes * 100) / total) : 0;
        const bar = make("span", { className: "cg-bar" });
        bar.style.setProperty("--pct", `${pct}%`);
        return make("li", {}, make("span", { className: "cg-opt", textContent: `!${i + 1} ${o.text}` }), bar, make("span", { className: "cg-pct", textContent: `${pct} % · ${o.votes}` }));
      });
      const next = JSON.stringify(poll);
      if (next !== shape) {
        shape = next;
        ui.pollView.replaceChildren(
          poll.question ? make("p", { className: "cg-question", textContent: poll.question }) : null,
          make("ol", { className: "cg-results" }, ...rows),
          make("p", { className: "detail", textContent: t(poll.open ? "games.poll.open" : "games.poll.closed", { n: total }) }),
        );
      }
    }
    const q = g.queue ?? { open: false, list: [] };
    ui.queueOpen = q.open;
    ui.queueToggle.textContent = t(q.open ? "games.queue.close" : "games.queue.open");
    ui.queueNext.disabled = !q.list.length;
    ui.queueClear.disabled = !q.list.length;
    ui.queueEmpty.hidden = q.list.length > 0;
    ui.queueEmpty.textContent = t(q.open ? "games.queue.empty_open" : "games.queue.empty");
    const ids = q.list.map((w) => w.key).join("|");
    if (ui.queueList.dataset.ids !== ids) {
      ui.queueList.dataset.ids = ids;
      ui.queueList.replaceChildren(...q.list.map((w) => {
        const remove = make("button", { type: "button", className: "cg-remove", textContent: "×" });
        remove.setAttribute("aria-label", t("games.queue.remove", { user: w.user }));
        remove.addEventListener("click", () => act(remove, () => opts.call("queue_remove", { key: w.key })));
        return make("li", {}, make("span", { className: `mb-logo ${LOGOS[w.platform] ?? ""}` }), make("span", { className: "cg-user", textContent: w.user }), remove);
      }));
    }
    const c = g.credits ?? { subs: 0, gifters: 0, raids: 0, chatters: 0, top: [] };
    ui.credInfo.textContent = t("games.credits.count", { raids: c.raids, subs: c.subs, gifters: c.gifters, chatters: c.chatters });
    ui.credTop.textContent = c.top.length ? t("games.credits.top", { names: c.top.slice(0, 5).map((x) => x.user).join(", ") }) : "";
    const s = g.subathon;
    ui.subForm.hidden = !!s;
    ui.subView.hidden = !s;
    if (s) {
      ui.subTime.textContent = clock(s.left);
      ui.subInfo.textContent = t(s.paused ? "games.sub.paused" : "games.sub.running", { subs: s.subs, per: s.per_sub });
      ui.subPause.textContent = t(s.paused ? "games.sub.resume" : "games.sub.pause");
    }
  }

  async function tick() {
    if (!opts?.visible()) return;
    try {
      const s = await opts.read();
      opts.state?.(s);
      if (s?.games_on) render(s.games);
    } catch {
      // Le PC ne répond pas : on réessaie au prochain tour.
    }
  }

  return {
    /** `o` : { box, call(action, args), read(), visible(), state(s) }. */
    start(o) {
      opts = o;
      ui = null;
      clearInterval(timer);
      timer = setInterval(tick, 1000);
      tick();
    },
    render,
  };
})();
