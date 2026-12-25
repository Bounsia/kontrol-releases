// Bloc-notes : la même carte sur le PC et le téléphone. Les notes sont
// gardées sur le PC (module « notes ») ; ici, seulement l'affichage.
// Mémos vocaux : enregistrés sur le téléphone, gardés et écoutés sur le PC
// (allumés seulement depuis le PC).

document.addEventListener("DOMContentLoaded", () => {
  const card = document.getElementById("x-notes");
  if (!card) return;
  const el = (id) => document.getElementById(id);
  const call = (action, args = {}) =>
    typeof callModule === "function" ? callModule("notes", action, args) : invoke("call", { module: "notes", action, args });
  let shown = "";
  const onPhone = typeof callModule === "function";
  const onPhoneUi = Boolean(document.getElementById("tabbar"));
  // Chaque écran a son style de bouton.
  const BTN = onPhoneUi ? "chip-btn" : "btn ghost small";
  const MAX_SECS = 180;
  let voiceOn = false;
  let rec = null;
  let playing = null;

  function render(r) {
    const notes = r?.notes ?? [];
    const here = new Set(r?.for_game ?? []);
    nowGame = r?.playing ?? null;
    games = [...new Set([nowGame, ...notes.map((n) => n.game)].filter(Boolean))];
    const key = JSON.stringify([notes, r?.for_game ?? [], nowGame]);
    if (key === shown) return;
    shown = key;
    el("notes-list").replaceChildren(
      ...notes.map((n) => {
        const li = document.createElement("li");
        li.className = "note" + (n.done ? " done" : "") + (here.has(n.id) ? " for-game" : "");
        li.hidden = leaving.has(n.id);
        li.dataset.note = n.id;
        const box = document.createElement("input");
        box.type = "checkbox";
        box.checked = n.done;
        box.setAttribute("aria-label", t("notes.check"));
        box.addEventListener("change", () => run("toggle", { id: n.id }));
        const text = document.createElement("span");
        text.className = "note-text";
        text.title = t("notes.edit_hint");
        // Deux appuis (ou double-clic) sur le texte : on le corrige sur place.
        text.addEventListener("dblclick", () => {
          const field = document.createElement("input");
          field.type = "text";
          field.maxLength = 1000;
          field.className = "text note-edit";
          field.value = n.text;
          field.setAttribute("aria-label", t("notes.edit_hint"));
          let done = false;
          const finish = async (save) => {
            if (done) return;
            done = true;
            field.replaceWith(text);
            if (save && field.value.trim() && field.value.trim() !== n.text) {
              shown = "";
              await run("edit", { id: n.id, text: field.value });
            }
          };
          field.addEventListener("keydown", (e) => {
            if (e.key === "Enter") finish(true);
            if (e.key === "Escape") finish(false);
          });
          field.addEventListener("blur", () => finish(true));
          text.replaceWith(field);
          field.focus();
        });
        text.textContent = n.text;
        const del = document.createElement("button");
        del.type = "button";
        del.className = "note-del";
        del.textContent = "✕";
        del.setAttribute("aria-label", t("notes.remove"));
        del.addEventListener("click", () => removeSoon(li, n));
        if (onPhoneUi) swipeAway(li, () => removeSoon(li, n));
        // Rappel : une heure choisie, ou rien.
        const bell = document.createElement("button");
        bell.type = "button";
        bell.className = "note-bell" + (n.remind || n.here ? " on" : "");
        bell.textContent = "⏰";
        bell.setAttribute("aria-label", n.here ? t("notes.here_set") : n.remind ? t("notes.remind_set", { when: when(n.remind) }) : t("notes.remind"));
        bell.title = bell.getAttribute("aria-label");
        bell.addEventListener("click", () => pick(li, n));
        // Épinglée : elle reste en haut (3 au plus, c'est le PC qui compte).
        const pin = small("note-pin" + (n.pinned ? " on" : ""), "📌", t(n.pinned ? "notes.unpin" : "notes.pin"), () => run("pin", { id: n.id, on: !n.pinned }));
        pin.setAttribute("aria-pressed", String(Boolean(n.pinned)));
        if (n.voice) {
          const play = document.createElement("button");
          play.type = "button";
          play.className = "note-play";
          play.textContent = "▶";
          play.setAttribute("aria-label", t("notes.voice_play"));
          play.title = play.getAttribute("aria-label");
          play.addEventListener("click", () => listen(n.id, play));
          li.append(box, play, text, ...game(li, n), pin, bell, del);
        } else {
          li.append(box, text, ...game(li, n), pin, bell, del);
        }
        if (n.game) {
          const tag = small("note-when link-btn note-tag", t(here.has(n.id) ? "notes.game_now" : "notes.game_set", { game: n.game }), t("notes.game"), () => pickGame(li, n));
          tag.removeAttribute("aria-label");
          li.append(tag);
        }
        if (n.remind || n.here) {
          const tag = document.createElement("small");
          tag.className = "note-when";
          tag.textContent = n.here ? t("notes.here_set") : n.repeat ? t("notes.repeat_set", { days: dayNames(n.repeat.days), time: hour(n.remind) }) : t("notes.remind_set", { when: when(n.remind) });
          li.append(tag);
        }
        if (n.items?.length) li.append(checklist(n));
        else if (!n.voice && looksLikeList(n.text)) {
          const make = document.createElement("button");
          make.type = "button";
          make.className = "link link-btn note-tolist";
          make.textContent = t("notes.to_list");
          make.addEventListener("click", () => run("to_list", { id: n.id }));
          li.append(make);
        }
        return li;
      }),
    );
    all = notes;
    search();
    el("notes-empty").hidden = notes.length > 0;
    el("notes-clear").hidden = !notes.some((n) => n.done);
  }

  // Le jeu ouvert en ce moment, et ceux déjà liés à une note.
  let nowGame = null;
  let games = [];

  /** Lier la note à un jeu : elle passe devant quand ce jeu est ouvert. Sur
   *  le téléphone, la place manque sur la ligne : le bouton est sous ⏰. */
  function game(li, n) {
    if (onPhoneUi) return [];
    const label = n.game ? t("notes.game_set", { game: n.game }) : t("notes.game");
    return [small("note-pin note-game" + (n.game ? " on" : ""), "🎮", label, () => pickGame(li, n))];
  }

  function pickGame(li, n) {
    const open = li.querySelector(".note-pick");
    open?.remove();
    if (open?.dataset.kind === "game") return;
    const box = document.createElement("div");
    box.className = "note-pick";
    box.dataset.kind = "game";
    const link = (name) => {
      shown = "";
      run("game", { id: n.id, game: name });
    };
    const quick = document.createElement("div");
    quick.className = "note-quick";
    for (const name of games.filter((g) => g !== n.game).slice(0, 6)) quick.append(small(BTN, name === nowGame ? t("notes.game_playing", { game: name }) : name, t("notes.game_link", { game: name }), () => link(name)));
    const field = document.createElement("input");
    field.type = "text";
    field.maxLength = 60;
    field.className = "text note-game-name";
    field.placeholder = t("notes.game_name");
    field.setAttribute("aria-label", t("notes.game_name"));
    const ok = small(`${onPhoneUi ? "pill" : "btn small"} note-ok`, "OK", t("notes.game"), () => field.value.trim() && link(field.value));
    field.addEventListener("keydown", (e) => e.key === "Enter" && ok.click());
    const hint = document.createElement("p");
    hint.className = "detail small";
    hint.textContent = t("notes.game_hint");
    box.append(quick, field, ok);
    if (n.game) box.append(small(BTN, t("notes.game_clear"), t("notes.game_clear"), () => link(null)));
    box.append(hint);
    li.append(box);
    if (!onPhoneUi) field.focus();
  }

  // ---------- chercher ----------
  /** Sans accent ni majuscule : « Épée » se trouve avec « epee ». */
  const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("œ", "oe").replaceAll("æ", "ae").replaceAll("ß", "ss");
  let all = [];
  /** Tous les mots tapés, dans la note ou dans sa liste à cocher. */
  function search() {
    const field = el("notes-search");
    const query = field.value.trim();
    field.hidden = all.length < 2 && !query;
    const words = plain(query).split(/\s+/).filter(Boolean);
    let found = 0;
    for (const li of el("notes-list").children) {
      const n = all.find((x) => String(x.id) === li.dataset.note);
      const text = n ? plain([n.text, ...(n.items ?? []).map((i) => i.text)].join("\n")) : "";
      const yes = words.every((w) => text.includes(w));
      li.hidden = !yes || leaving.has(n?.id);
      if (!li.hidden) found++;
    }
    el("notes-none").hidden = !query || found > 0;
    el("notes-none").textContent = el("notes-none").hidden ? "" : t("notes.search_none", { text: query });
  }
  el("notes-search").addEventListener("input", search);

  function small(cls, text, label, action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.textContent = text;
    b.title = label;
    b.setAttribute("aria-label", label);
    b.addEventListener("click", action);
    return b;
  }

  /** « Avant le live : micro, titre » ou plusieurs lignes : ça ressemble à une liste. */
  const looksLikeList = (text) => /\S\s*\n\s*\S/.test(text) || (/^[^:\n]{2,60}:(?!\/\/)\s*\S/.test(text) && /[,;]/.test(text.slice(text.indexOf(":"))));

  /** Les lignes à cocher d'une liste, de quoi en ajouter, et « Tout décocher ». */
  function checklist(n) {
    const box = document.createElement("div");
    box.className = "note-items";
    const list = document.createElement("ul");
    n.items.forEach((item, i) => {
      const li = document.createElement("li");
      li.className = "note-item" + (item.done ? " done" : "");
      const label = document.createElement("label");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = item.done;
      check.addEventListener("change", () => run("item_toggle", { id: n.id, i }));
      const text = document.createElement("span");
      text.textContent = item.text;
      label.append(check, text);
      li.append(label, small("note-item-del", "✕", t("notes.item_remove", { name: item.text }), () => run("item_remove", { id: n.id, i })));
      list.append(li);
    });
    const more = document.createElement("input");
    more.type = "text";
    more.maxLength = 200;
    more.className = "text note-more";
    more.placeholder = t("notes.item_add");
    more.setAttribute("aria-label", t("notes.item_add"));
    more.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter" || !more.value.trim()) return;
      e.preventDefault();
      if (await run("item_add", { id: n.id, text: more.value })) el("notes-list").querySelector(`[data-note="${n.id}"] .note-more`)?.focus();
    });
    box.append(list, more);
    if (n.items.some((x) => x.done)) box.append(small(`${BTN} note-reset`, t("notes.items_reset"), t("notes.items_reset"), () => run("items_reset", { id: n.id })));
    return box;
  }

  /** Glisser une note vers la gauche la supprime (« Annuler » pendant 5 s). */
  function swipeAway(li, gone) {
    let from = null;
    const back = () => {
      from = null;
      li.style.transform = "";
      li.classList.remove("leaving");
    };
    li.addEventListener("touchstart", (e) => (from = e.touches.length === 1 && !e.target.closest("input, button") ? [e.touches[0].clientX, e.touches[0].clientY] : null), { passive: true });
    li.addEventListener("touchmove", (e) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from[0];
      if (Math.abs(e.touches[0].clientY - from[1]) > Math.abs(dx) && Math.abs(dx) < 20) return back();
      li.style.transform = `translateX(${Math.min(0, dx)}px)`;
      li.classList.toggle("leaving", dx < -90);
    }, { passive: true });
    li.addEventListener("touchend", () => {
      const away = li.classList.contains("leaving");
      back();
      if (away) gone();
    });
    li.addEventListener("touchcancel", back);
  }

  // La note disparaît tout de suite, mais le PC ne l'efface que 5 secondes
  // plus tard : « Annuler » la remet telle quelle (rappel et mémo compris).
  const leaving = new Map();
  function removeSoon(li, n) {
    li.hidden = true;
    const send = () => {
      clearTimeout(leaving.get(n.id)?.timer);
      leaving.delete(n.id);
      return run("remove", { id: n.id });
    };
    leaving.set(n.id, { send, timer: setTimeout(send, 5000) });
    toast(t("notes.removed"), {
      duration: 5000,
      action: {
        label: t("undo.label"),
        run: () => {
          const waiting = leaving.get(n.id);
          if (!waiting) return;
          clearTimeout(waiting.timer);
          leaving.delete(n.id);
          li.hidden = false;
        },
      },
    });
  }
  // Page quittée avant les 5 secondes : on efface maintenant.
  window.addEventListener("pagehide", () => [...leaving.values()].forEach((x) => x.send()));

  const when = (secs) =>
    new Date(secs * 1000).toLocaleString(document.documentElement.lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const hour = (secs) => new Date(secs * 1000).toLocaleTimeString(document.documentElement.lang, { hour: "2-digit", minute: "2-digit" });
  // 0 = lundi, comme sur le PC (le 1er janvier 2024 était un lundi).
  const dayName = (d, weekday) => new Date(2024, 0, 1 + d).toLocaleDateString(document.documentElement.lang, { weekday });
  const dayNames = (days) => (days.length === 7 ? t("notes.every_day") : days.map((d) => dayName(d, days.length > 2 ? "short" : "long")).join(", "));
  const weekday = (date) => (date.getDay() + 6) % 7;
  const localInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  /** Le petit choix d'heure sous une note. */
  function pick(li, n) {
    li.querySelector(".note-pick")?.remove();
    const box = document.createElement("div");
    box.className = "note-pick";
    const label = document.createElement("label");
    label.textContent = t("notes.remind_label");
    const input = document.createElement("input");
    input.type = "datetime-local";
    const soon = new Date(Date.now() + 3600 * 1000);
    input.value = localInput(n.remind ? new Date(n.remind * 1000) : soon);
    input.min = localInput(new Date());
    label.append(input);
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = `${onPhoneUi ? "pill" : "btn small"} note-ok`;
    ok.textContent = "OK";
    // « Répéter chaque » : les jours cochés, à l'heure choisie.
    const days = new Set(n.repeat?.days ?? []);
    const repeat = document.createElement("div");
    repeat.className = "note-days";
    repeat.setAttribute("role", "group");
    repeat.setAttribute("aria-label", t("notes.repeat"));
    const title = document.createElement("span");
    title.textContent = t("notes.repeat");
    repeat.append(title);
    for (let d = 0; d < 7; d++) {
      const b = small("note-day", dayName(d, "short"), dayName(d, "long"), () => {
        if (!days.delete(d)) days.add(d);
        b.setAttribute("aria-pressed", String(days.has(d)));
      });
      b.setAttribute("aria-pressed", String(days.has(d)));
      repeat.append(b);
    }
    ok.addEventListener("click", async () => {
      const first = new Date(input.value);
      if (!Number.isFinite(first.getTime())) return;
      // Le premier rappel tombe un jour coché, et jamais dans le passé.
      if (days.size) while (!days.has(weekday(first)) || first.getTime() <= Date.now()) first.setDate(first.getDate() + 1);
      shown = "";
      const at = Math.floor(first.getTime() / 1000);
      await run("remind", days.size ? { id: n.id, at, days: [...days].sort(), day: weekday(first) } : { id: n.id, at });
    });
    // Les heures les plus demandées, en un appui.
    const quick = document.createElement("div");
    quick.className = "note-quick";
    const at = (h, days) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      d.setHours(h, 0, 0, 0);
      return d;
    };
    const choices = [["hour", new Date(Date.now() + 3600 * 1000)], ["evening", at(19, 0)], ["morning", at(9, 1)]];
    for (const [key, d] of choices) {
      if (d.getTime() <= Date.now()) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.className = onPhoneUi ? "chip-btn" : "btn ghost small";
      b.textContent = t(`notes.quick.${key}`);
      b.addEventListener("click", () => {
        shown = "";
        run("remind", { id: n.id, at: Math.floor(d.getTime() / 1000) });
      });
      quick.append(b);
    }
    quick.append(
      small(BTN, t("notes.here"), t("notes.here"), () => {
        shown = "";
        run("remind", { id: n.id, here: true });
      }),
    );
    box.append(quick, label, repeat, ok);
    if (onPhoneUi) box.append(small(`${BTN} note-game`, `🎮 ${t("notes.game")}`, t("notes.game"), () => pickGame(li, n)));
    if (n.remind || n.here) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = BTN;
      clear.textContent = t("notes.remind_clear");
      clear.addEventListener("click", () => {
        shown = "";
        run("remind", { id: n.id, at: null });
      });
      box.append(clear);
    }
    li.append(box);
    input.focus();
  }

  /** Écouter un mémo (le son vient du PC, rien n'est gardé ici). */
  async function listen(id, button) {
    if (playing) {
      const same = playing.id === id;
      playing.audio.pause();
      playing.button.textContent = "▶";
      URL.revokeObjectURL(playing.url);
      playing = null;
      if (same) return;
    }
    el("notes-msg").textContent = "";
    try {
      const r = await call("voice_get", { id });
      const bin = atob(r.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: r.mime }));
      const audio = new Audio(url);
      playing = { id, audio, url, button };
      button.textContent = "⏸";
      audio.addEventListener("ended", () => {
        if (playing?.audio !== audio) return;
        button.textContent = "▶";
        URL.revokeObjectURL(url);
        playing = null;
      });
      await audio.play();
    } catch (e) {
      el("notes-msg").textContent = humanError(e);
    }
  }

  const clock = (secs) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  function pickMime() {
    for (const m of ["audio/mp4", "audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm"]) {
      if (window.MediaRecorder?.isTypeSupported?.(m)) return m;
    }
    return "";
  }

  /** Enregistrer un mémo sur le téléphone, puis l'envoyer au PC. */
  async function record() {
    const button = el("notes-voice");
    if (rec) {
      rec.recorder.stop();
      return;
    }
    el("notes-msg").textContent = "";
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      el("notes-msg").textContent = t("notes.voice_mic_denied");
      return;
    }
    const mime = pickMime();
    const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    const parts = [];
    const started = Date.now();
    rec = { recorder, stream, timer: null };
    const show = () => {
      const secs = Math.floor((Date.now() - started) / 1000);
      button.textContent = t("notes.voice_stop", { time: clock(secs) });
      if (secs >= MAX_SECS && recorder.state === "recording") recorder.stop();
    };
    recorder.addEventListener("dataavailable", (e) => e.data.size && parts.push(e.data));
    recorder.addEventListener("stop", async () => {
      const dropped = rec?.dropped;
      clearInterval(rec?.timer);
      stream.getTracks().forEach((tr) => tr.stop());
      rec = null;
      if (dropped) {
        button.textContent = t("notes.voice_record");
        button.classList.remove("recording");
        return;
      }
      const secs = Math.max(1, Math.round((Date.now() - started) / 1000));
      button.textContent = t("notes.voice_sending");
      button.disabled = true;
      try {
        const blob = new Blob(parts, { type: recorder.mimeType || mime });
        const data = await new Promise((ok, ko) => {
          const reader = new FileReader();
          reader.onload = () => ok(String(reader.result).split(",")[1] ?? "");
          reader.onerror = ko;
          reader.readAsDataURL(blob);
        });
        shown = "";
        await run("voice_add", { data, secs });
      } finally {
        button.disabled = false;
        button.textContent = t("notes.voice_record");
        button.classList.remove("recording");
      }
    });
    recorder.start();
    button.classList.add("recording");
    show();
    rec.timer = setInterval(show, 500);
  }

  /** Appli verrouillée : le micro et le son s'arrêtent tout de suite. */
  window.kontrolNotesLock = () => {
    if (rec) {
      rec.dropped = true;
      rec.recorder.stop();
    }
    if (playing) {
      playing.audio.pause();
      playing.button.textContent = "▶";
      URL.revokeObjectURL(playing.url);
      playing = null;
    }
  };

  async function refreshVoice() {
    try {
      voiceOn = (await call("voice_status")).enabled === true;
    } catch {
      voiceOn = false; // PC plus ancien : pas de mémos vocaux
    }
    const canRecord = onPhone && !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder;
    if (el("notes-voice")) el("notes-voice").hidden = !(voiceOn && canRecord) && !rec;
    if (el("notes-voice-on")) el("notes-voice-on").checked = voiceOn;
  }

  async function run(action, args) {
    el("notes-msg").textContent = "";
    try {
      render(await call(action, args));
      return true;
    } catch (e) {
      el("notes-msg").textContent = humanError(e);
      // Gardée sur le téléphone, elle partira plus tard : le champ se vide.
      return e?.code === "net.queued";
    }
  }

  async function add() {
    const text = el("notes-input").value;
    if (!text.trim()) return;
    if (await run("add", { text })) el("notes-input").value = "";
    grow();
  }
  /** Le champ grandit avec le texte (téléphone). */
  function grow() {
    const field = el("notes-input");
    if (field.tagName !== "TEXTAREA") return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight + 4}px`;
  }
  el("notes-input").addEventListener("input", grow);

  el("notes-add").addEventListener("click", add);
  el("notes-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      add();
    }
  });
  el("notes-clear").addEventListener("click", () => run("clear_done"));
  el("notes-voice")?.addEventListener("click", () => record());
  el("notes-voice-on")?.addEventListener("change", async (e) => {
    try {
      await call("voice_set", { enabled: e.target.checked });
    } catch (err) {
      el("notes-msg").textContent = humanError(err);
    }
    refreshVoice();
  });

  const visible = () => document.visibilityState === "visible" && !card.hidden && card.getClientRects().length > 0;
  const tick = async () => {
    if (visible() && document.activeElement !== el("notes-input") && !card.querySelector(".note-pick, .note-edit, .note-more:focus")) {
      try {
        render(await call("list"));
        await refreshVoice();
      } catch {
        // Module éteint ou PC injoignable : la carte le dit déjà ailleurs.
      }
    }
    setTimeout(tick, typeof isEco === "function" && isEco() ? 12_000 : 4000);
  };
  tick();
});
