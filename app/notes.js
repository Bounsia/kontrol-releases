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
  const MAX_SECS = 180;
  let voiceOn = false;
  let rec = null;
  let playing = null;

  function render(r) {
    const notes = r?.notes ?? [];
    const key = JSON.stringify(notes);
    if (key === shown) return;
    shown = key;
    el("notes-list").replaceChildren(
      ...notes.map((n) => {
        const li = document.createElement("li");
        li.className = "note" + (n.done ? " done" : "");
        li.hidden = leaving.has(n.id);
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
        bell.className = "note-bell" + (n.remind ? " on" : "");
        bell.textContent = "⏰";
        bell.setAttribute("aria-label", n.remind ? t("notes.remind_set", { when: when(n.remind) }) : t("notes.remind"));
        bell.title = bell.getAttribute("aria-label");
        bell.addEventListener("click", () => pick(li, n));
        if (n.voice) {
          const play = document.createElement("button");
          play.type = "button";
          play.className = "note-play";
          play.textContent = "▶";
          play.setAttribute("aria-label", t("notes.voice_play"));
          play.title = play.getAttribute("aria-label");
          play.addEventListener("click", () => listen(n.id, play));
          li.append(box, play, text, bell, del);
        } else {
          li.append(box, text, bell, del);
        }
        if (n.remind) {
          const tag = document.createElement("small");
          tag.className = "note-when";
          tag.textContent = t("notes.remind_set", { when: when(n.remind) });
          li.append(tag);
        }
        return li;
      }),
    );
    el("notes-empty").hidden = notes.length > 0;
    el("notes-clear").hidden = !notes.some((n) => n.done);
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
    ok.className = "btn small";
    ok.textContent = "OK";
    ok.addEventListener("click", async () => {
      const at = Math.floor(new Date(input.value).getTime() / 1000);
      if (Number.isFinite(at)) {
        shown = "";
        await run("remind", { id: n.id, at });
      }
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
    box.append(quick, label, ok);
    if (n.remind) {
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "btn ghost small";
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
      return false;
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
    if (visible() && document.activeElement !== el("notes-input") && !card.querySelector(".note-pick, .note-edit")) {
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
