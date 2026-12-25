"use strict";
// Kontrol by Bounsia — le téléphone comme scanner : une photo d'une feuille
// devient une page droite, fond enlevé, dans un PDF envoyé au PC. Tout se
// passe sur ce téléphone ; rien n'y reste une fois le PDF parti.

const Scan = (() => {
  const LONG = 2000; // le grand côté d'une page, en points : 170 points par pouce sur une A4
  const canvasOf = (w, h) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  const ctxOf = (c) => c.getContext("2d", { willReadFrequently: true });

  // ---------- trouver la feuille ----------
  /** Le seuil qui sépare le mieux le clair du sombre (Otsu). */
  function threshold(gray) {
    const hist = new Uint32Array(256);
    for (const g of gray) hist[g]++;
    let sum = 0;
    for (let i = 0; i < 256; i++) sum += i * hist[i];
    let [below, sumBelow, best, at] = [0, 0, -1, 128];
    for (let i = 0; i < 256; i++) {
      below += hist[i];
      const above = gray.length - below;
      if (!below || !above) continue;
      sumBelow += i * hist[i];
      const gap = sumBelow / below - (sum - sumBelow) / above;
      const score = below * above * gap * gap;
      if (score > best) [best, at] = [score, i];
    }
    return at;
  }

  /** Les quatre coins (0 à 1), dans l'ordre haut gauche, haut droit, bas
   *  droit, bas gauche. `sure` : faux quand on n'a pas vu de feuille. */
  function corners(source) {
    const k = 320 / Math.max(source.width, source.height);
    const c = canvasOf(source.width * k, source.height * k);
    const x = ctxOf(c);
    x.filter = "blur(2px)";
    x.drawImage(source, 0, 0, c.width, c.height);
    const [w, h] = [c.width, c.height];
    const px = x.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10;
    const cut = threshold(gray);
    // La plus grande zone claire d'un seul tenant.
    const seen = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let big = null;
    for (let start = 0; start < gray.length; start++) {
      if (seen[start] || gray[start] <= cut) continue;
      let top = 0;
      stack[top++] = start;
      seen[start] = 1;
      const zone = { n: 0, tl: [Infinity], tr: [-Infinity], br: [-Infinity], bl: [Infinity] };
      while (top) {
        const p = stack[--top];
        const [px0, py0] = [p % w, (p / w) | 0];
        zone.n++;
        const [s, d] = [px0 + py0, px0 - py0];
        if (s < zone.tl[0]) zone.tl = [s, px0, py0];
        if (d > zone.tr[0]) zone.tr = [d, px0, py0];
        if (s > zone.br[0]) zone.br = [s, px0, py0];
        if (d < zone.bl[0]) zone.bl = [d, px0, py0];
        for (const [q, ok] of [[p - 1, px0 > 0], [p + 1, px0 < w - 1], [p - w, py0 > 0], [p + w, py0 < h - 1]]) {
          if (ok && !seen[q] && gray[q] > cut) {
            seen[q] = 1;
            stack[top++] = q;
          }
        }
      }
      if (!big || zone.n > big.n) big = zone;
    }
    const all = [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]];
    if (!big) return { points: all, sure: false };
    const points = [big.tl, big.tr, big.br, big.bl].map(([, a, b]) => [a / (w - 1), b / (h - 1)]);
    // Une vraie feuille remplit son contour, et n'est ni minuscule ni toute la photo.
    let area = 0;
    points.forEach(([a, b], i) => {
      const [c2, d2] = points[(i + 1) % 4];
      area += (a * d2 - c2 * b) / 2;
    });
    const sure = area > 0.12 && area < 0.985 && big.n / (w * h) > area * 0.75;
    return { points: sure ? points : all, sure };
  }

  // ---------- redresser ----------
  /** La transformation qui envoie le carré unité sur les quatre coins. */
  function project([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
    const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
    const [dx1, dx2, dy1, dy2] = [x1 - x2, x3 - x2, y1 - y2, y3 - y2];
    const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
    const g = (sx * dy2 - dx2 * sy) / den;
    const i = (dx1 * sy - sx * dy1) / den;
    const [a, b, c, d] = [x1 - x0 + g * x1, x3 - x0 + i * x3, y1 - y0 + g * y1, y3 - y0 + i * y3];
    return (u, v) => {
      const z = g * u + i * v + 1;
      return [(a * u + b * v + x0) / z, (c * u + d * v + y0) / z];
    };
  }

  function straighten(source, points) {
    const pts = points.map(([a, b]) => [a * (source.width - 1), b * (source.height - 1)]);
    const long = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let w = Math.max(long(pts[0], pts[1]), long(pts[3], pts[2]), 8);
    let h = Math.max(long(pts[0], pts[3]), long(pts[1], pts[2]), 8);
    // Presque une A4 : exactement une A4.
    const ratio = Math.max(w, h) / Math.min(w, h);
    if (Math.abs(ratio - Math.SQRT2) < 0.12) w > h ? (h = w / Math.SQRT2) : (w = h / Math.SQRT2);
    const k = LONG / Math.max(w, h);
    const out = canvasOf(w * k, h * k);
    const [ow, oh] = [out.width, out.height];
    const from = ctxOf(source).getImageData(0, 0, source.width, source.height);
    const x = ctxOf(out);
    const to = x.createImageData(ow, oh);
    const at = project(pts);
    const [sw, s, d] = [source.width, from.data, to.data];
    for (let y = 0, o = 0; y < oh; y++) {
      for (let c = 0; c < ow; c++, o += 4) {
        const [fx, fy] = at((c + 0.5) / ow, (y + 0.5) / oh);
        const ix = Math.min(sw - 2, Math.max(0, fx | 0));
        const iy = Math.min(source.height - 2, Math.max(0, fy | 0));
        const [tx, ty] = [Math.min(1, Math.max(0, fx - ix)), Math.min(1, Math.max(0, fy - iy))];
        const p = (iy * sw + ix) * 4;
        const q = p + sw * 4;
        for (let n = 0; n < 3; n++) d[o + n] = (s[p + n] * (1 - tx) + s[p + 4 + n] * tx) * (1 - ty) + (s[q + n] * (1 - tx) + s[q + 4 + n] * tx) * ty;
        d[o + 3] = 255;
      }
    }
    x.putImageData(to, 0, 0);
    return out;
  }

  // ---------- enlever le fond ----------
  /** `color` : papier blanc, couleurs gardées ; `bw` : noir et blanc ;
   *  `photo` : rien n'est changé. L'ombre de la main part avec le fond. */
  function clean(page, mode) {
    if (mode === "photo") return page;
    const [w, h] = [page.width, page.height];
    // La lumière du papier : l'endroit le plus clair de chaque petit carré, lissé.
    // Des carrés à la mesure de la page : l'aperçu réduit montre le vrai résultat.
    const step = Math.max(3, Math.round(Math.max(w, h) / 83));
    const small = canvasOf(w / step, h / step);
    const [gw, gh] = [small.width, small.height];
    const src = ctxOf(page).getImageData(0, 0, w, h);
    const s = src.data;
    const light = ctxOf(small).createImageData(gw, gh);
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const best = [0, 0, 0];
        for (let y = Math.floor((gy * h) / gh); y < Math.min(h, ((gy + 1) * h) / gh); y += 2) {
          for (let x = Math.floor((gx * w) / gw); x < Math.min(w, ((gx + 1) * w) / gw); x += 2) {
            const p = (y * w + x) * 4;
            for (let n = 0; n < 3; n++) if (s[p + n] > best[n]) best[n] = s[p + n];
          }
        }
        light.data.set([...best, 255], (gy * gw + gx) * 4);
      }
    }
    // Un carré tout sombre (photo, gros titre) prend la lumière de ses voisins.
    const l = light.data;
    const near = Uint8ClampedArray.from(l);
    for (let gy = 0; gy < gh; gy++)
      for (let gx = 0; gx < gw; gx++)
        for (let n = 0; n < 3; n++) {
          let m = 0;
          for (let y = Math.max(0, gy - 6); y <= Math.min(gh - 1, gy + 6); y++) for (let x = Math.max(0, gx - 6); x <= Math.min(gw - 1, gx + 6); x++) m = Math.max(m, l[(y * gw + x) * 4 + n]);
          near[(gy * gw + gx) * 4 + n] = m;
        }
    light.data.set(near);
    ctxOf(small).putImageData(light, 0, 0);
    const wide = canvasOf(w, h);
    const wx = ctxOf(wide);
    wx.imageSmoothingQuality = "high";
    wx.drawImage(small, 0, 0, w, h);
    const b = wx.getImageData(0, 0, w, h).data;
    // Au-dessus de 88 % de la lumière : du papier. Sous 25 % : de l'encre.
    const lift = (i) => (s[i] / Math.max(40, b[i]) - 0.25) * 404.8; // 255 / 0,63 ; le tableau borne de 0 à 255
    for (let p = 0; p < s.length; p += 4) {
      s[p] = lift(p);
      s[p + 1] = lift(p + 1);
      s[p + 2] = lift(p + 2);
      if (mode === "bw") s[p] = s[p + 1] = s[p + 2] = ((s[p] * 3 + s[p + 1] * 6 + s[p + 2]) / 10 - 89) * 2.2;
    }
    const out = canvasOf(w, h);
    ctxOf(out).putImageData(src, 0, 0);
    return out;
  }

  // ---------- le PDF ----------
  /** Net, ou léger pour les pièces jointes limitées. */
  const WEIGHTS = { sharp: { side: LONG, quality: 0.82 }, light: { side: 1300, quality: 0.55 } };
  function shrink(c, side) {
    const k = side / Math.max(c.width, c.height);
    if (k >= 1) return c;
    const out = canvasOf(c.width * k, c.height * k);
    const x = ctxOf(out);
    x.imageSmoothingQuality = "high";
    x.drawImage(c, 0, 0, out.width, out.height);
    return out;
  }
  const jpegOf = (c, weight) => bytesOf(shrink(c, WEIGHTS[weight].side).toDataURL("image/jpeg", WEIGHTS[weight].quality).split(",")[1]);
  /** Un quart de tour vers la droite. */
  function turn(c) {
    const out = canvasOf(c.height, c.width);
    const x = ctxOf(out);
    x.translate(out.width, 0);
    x.rotate(Math.PI / 2);
    x.drawImage(c, 0, 0);
    return out;
  }
  /** Une page par image, à la taille d'une A4 (ou de même largeur). */
  function pdf(pages, weight = "sharp") {
    const enc = new TextEncoder();
    const parts = [];
    let size = 0;
    const put = (x) => {
      const b = typeof x === "string" ? enc.encode(x) : x;
      parts.push(b);
      size += b.length;
    };
    const at = [];
    const obj = (n, body, stream) => {
      at[n] = size;
      put(`${n} 0 obj\n${body}\n`);
      if (stream) (put("stream\n"), put(stream), put("\nendstream\n"));
      put("endobj\n");
    };
    put("%PDF-1.4\n%\u00e9\u00e8\n");
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
    pages.forEach((c, i) => {
      const [p, img, txt] = [3 + i * 3, 4 + i * 3, 5 + i * 3];
      const k = 841.89 / Math.max(c.width, c.height);
      const [w, h] = [(c.width * k).toFixed(2), (c.height * k).toFixed(2)];
      const page = shrink(c, WEIGHTS[weight].side);
      const jpeg = jpegOf(page, weight);
      const draw = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /I Do Q`);
      obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I ${img} 0 R >> >> /Contents ${txt} 0 R >>`);
      obj(img, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
      obj(txt, `<< /Length ${draw.length} >>`, draw);
    });
    const xref = size;
    put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`);
    put(`trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }

  /** La photo du téléphone, à une taille raisonnable. */
  async function open(file) {
    const img = new Image();
    img.src = `data:${file.type || "image/jpeg"};base64,${await sliceBase64(file)}`;
    await img.decode().catch(() => {
      throw new KontrolError("files.not_an_image", "error.files.not_an_image");
    });
    const k = Math.min(1, 2600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvasOf(img.naturalWidth * k, img.naturalHeight * k);
    ctxOf(c).drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  return { corners, straighten, clean, pdf, open, turn, jpegOf };
})();

// ---------- l'écran ----------
(() => {
  const MODES = ["color", "bw", "photo"];
  const MOST = 20;
  let photo = null; // la photo en cours
  let points = [];
  let pages = []; // les pages redressées, avant nettoyage
  let mode = "color";
  let weight = "sharp";
  let estimate = 0; // le dernier calcul demandé : les plus vieux sont ignorés

  const defaultName = () => {
    const now = new Date();
    const two = (n) => String(n).padStart(2, "0");
    return `Scan ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}h${two(now.getMinutes())}`;
  };
  /** Un nom que Windows accepte ; vide, la date. */
  const fileName = () => `${$("scan-name").value.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\.pdf\s*$/i, "").replace(/\s+/g, " ").replace(/[. ]+$/, "").trim() || defaultName()}.pdf`;
  /** « Environ » : la première page, pesée pour de vrai, fois leur nombre. */
  async function weigh() {
    const mine = ++estimate;
    await breathe();
    if (!pages.length || mine !== estimate) return;
    const one = Scan.jpegOf(Scan.clean(pages[0], mode), weight).length;
    if (mine === estimate && pages.length) say("scan.about", { size: sizeText(one * pages.length) });
  }

  const show = (step) => {
    $("scan-crop").hidden = $("scan-crop-actions").hidden = step !== "crop";
    $("scan-done").hidden = step !== "done";
  };
  const say = (key, vars) => ($("scan-msg").textContent = key ? t(key, vars) : "");
  const breathe = () => new Promise((r) => setTimeout(r, 30)); // le temps d'afficher le message

  function paintCrop() {
    $("scan-lines").firstElementChild.setAttribute("points", points.map(([a, b]) => `${a * 100},${b * 100}`).join(" "));
    [...$("scan-handles").children].forEach((h, i) => {
      h.style.left = `${points[i][0] * 100}%`;
      h.style.top = `${points[i][1] * 100}%`;
    });
  }
  function handles() {
    const clamp = (n) => Math.min(1, Math.max(0, n));
    $("scan-handles").replaceChildren(
      ...["tl", "tr", "br", "bl"].map((id, i) => {
        const b = el("button", { type: "button", className: "scan-handle" });
        b.setAttribute("aria-label", t(`scan.corner_${id}`));
        b.addEventListener("pointerdown", (e) => b.setPointerCapture(e.pointerId));
        b.addEventListener("pointermove", (e) => {
          if (!b.hasPointerCapture(e.pointerId)) return;
          const r = $("scan-canvas").getBoundingClientRect();
          points[i] = [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
          paintCrop();
        });
        b.addEventListener("keydown", (e) => {
          const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!move) return;
          e.preventDefault();
          points[i] = [clamp(points[i][0] + move[0] / 100), clamp(points[i][1] + move[1] / 100)];
          paintCrop();
        });
        return b;
      }),
    );
  }
  function paintPages() {
    $("scan-pages").replaceChildren(
      ...pages.map((p, i) => {
        const view = Object.assign(document.createElement("canvas"), { width: 150, height: Math.round((150 * p.height) / p.width) });
        view.getContext("2d").drawImage(p, 0, 0, view.width, view.height);
        const del = el("button", { type: "button", className: "file-stop", textContent: "✕" });
        del.setAttribute("aria-label", t("scan.remove", { n: i + 1 }));
        del.addEventListener("click", () => {
          pages.splice(i, 1);
          paintPages();
        });
        const tool = (text, key, run, off) => {
          const b = el("button", { type: "button", className: "scan-tool", textContent: text, disabled: off });
          b.setAttribute("aria-label", t(key, { n: i + 1 }));
          b.addEventListener("click", () => (run(), paintPages()));
          return b;
        };
        const swap = (to) => ([pages[i], pages[to]] = [pages[to], pages[i]]);
        const tools = el("div", { className: "scan-tools" }, tool("←", "scan.before", () => swap(i - 1), i === 0), tool("⟳", "scan.turn", () => (pages[i] = Scan.turn(pages[i]))), tool("→", "scan.after", () => swap(i + 1), i === pages.length - 1));
        return el("li", {}, el("img", { src: Scan.clean(view, mode).toDataURL("image/jpeg", 0.8), alt: t("scan.page", { n: i + 1 }) }), del, tools);
      }),
    );
    $("scan-modes").replaceChildren(
      ...MODES.map((m) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: t(`scan.mode_${m}`) });
        b.setAttribute("aria-pressed", String(m === mode));
        b.addEventListener("click", () => ((mode = m), paintPages()));
        return b;
      }),
    );
    $("scan-weights").replaceChildren(
      ...["sharp", "light"].map((w) => {
        const b = el("button", { type: "button", className: "chip-btn", textContent: t(`scan.weight_${w}`) });
        b.setAttribute("aria-pressed", String(w === weight));
        b.addEventListener("click", () => ((weight = w), paintPages()));
        return b;
      }),
    );
    weigh().catch(() => {});
    $("scan-send").textContent = t("scan.send", { n: pages.length });
    $("scan-send").hidden = !pages.length;
    $("scan-more").hidden = pages.length >= MOST;
  }
  async function take(file) {
    if (!$("scan-sheet").open) $("scan-sheet").showModal();
    show("");
    say("scan.looking");
    await breathe();
    try {
      photo = await Scan.open(file);
    } catch (e) {
      say("");
      if (pages.length) show("done");
      else $("scan-sheet").close();
      throw e;
    }
    const found = Scan.corners(photo);
    points = found.points.map((p) => [...p]);
    const c = $("scan-canvas");
    [c.width, c.height] = [photo.width, photo.height];
    c.getContext("2d").drawImage(photo, 0, 0);
    handles();
    paintCrop();
    say(found.sure ? "scan.check" : "scan.by_hand");
    show("crop");
  }
  async function keep() {
    say("scan.working");
    await breathe();
    pages.push(Scan.straighten(photo, points));
    photo = null;
    say("");
    if (!$("scan-name").value) $("scan-name").value = defaultName();
    paintPages();
    show("done");
  }
  async function send() {
    say("scan.working");
    await breathe();
    const name = fileName();
    estimate++;
    // Une page à la fois : un vieux téléphone manque vite de mémoire.
    const ready = [];
    for (const p of pages) {
      ready.push(Scan.clean(p, mode));
      await breathe();
    }
    const file = new File([Scan.pdf(ready, weight)], name, { type: "application/pdf" });
    file.kontrolScan = true; // le PC le range dans le dossier des scans, s'il y en a un
    close();
    await sendFiles([file]);
  }
  function close() {
    photo = null;
    pages = [];
    estimate++;
    $("scan-name").value = "";
    say("");
    $("scan-canvas").width = $("scan-canvas").height = 1;
    $("scan-pages").replaceChildren();
    $("scan-sheet").close();
  }
  document.addEventListener("DOMContentLoaded", () => {
    // L'iPhone propose l'appareil photo ou la photothèque ; Android ouvre l'appareil photo.
    if (!/Android/i.test(navigator.userAgent)) $("scan-photo").removeAttribute("capture");
    const shoot = () => $("scan-photo").click();
    for (const id of ["scan-open", "scan-again", "scan-more"]) $(id).addEventListener("click", shoot);
    $("scan-photo").addEventListener("change", () => {
      const file = $("scan-photo").files[0];
      $("scan-photo").value = "";
      if (file) take(file).catch((e) => handleError(e));
    });
    $("scan-ok").addEventListener("click", (e) => press(e.currentTarget, keep));
    $("scan-send").addEventListener("click", (e) => press(e.currentTarget, send));
    // Des pages déjà faites ne se perdent pas d'un appui de trop.
    const leave = async () => (!pages.length || (await confirmSheet("scan_close", { n: pages.length }))) && close();
    $("scan-close").addEventListener("click", leave);
    $("scan-sheet").addEventListener("cancel", (e) => (e.preventDefault(), leave()));
    // Appli verrouillée : rien ne reste en mémoire.
    window.kontrolScanForget = () => $("scan-sheet").open && close();
  });
})();
