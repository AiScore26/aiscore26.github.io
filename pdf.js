/* =========================================================
   Générateur de PDF partagé (rapport + guide)
   Capture une copie hors écran de la page section par section (html2canvas),
   la met en page en A4 sans couper un élément en deux (jsPDF), puis télécharge le fichier.
   Bibliothèques : vendor/jspdf.umd.min.js et vendor/html2canvas.min.js (licence MIT), chargées au premier clic.
   ========================================================= */
(function () {
  const loaded = {};
  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error("Chargement impossible : " + src)); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  function slug(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  // Message de confirmation (styles .pdf-toast fournis par la feuille de style de la page)
  function toast(html, kind) {
    let t = document.getElementById("pdf-toast");
    if (!t) { t = document.createElement("div"); t.id = "pdf-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.className = "pdf-toast is-on " + (kind || "");
    t.innerHTML = `<div>${html}</div><button type="button" aria-label="Fermer">✕</button>`;
    t.querySelector("button").onclick = () => t.classList.remove("is-on");
    clearTimeout(t._h);
    if (kind !== "busy") t._h = setTimeout(() => t.classList.remove("is-on"), 14000);
  }

  const DEFAULT_ATOMS = "p, h1, h2, h3, h4, li, pre, figure, tr, dt, dd, blockquote";

  /**
   * opts = {
   *   vendor: "vendor/" (chemin vers les bibliothèques),
   *   box: élément hors écran contenant la copie à imprimer (déjà dans le document),
   *   bg: [r,g,b] couleur de fond des pages,
   *   atoms: sélecteur des éléments à ne jamais couper,
   *   breakBefore: sélecteur des sections qui commencent une nouvelle page (facultatif),
   *   keepWithNext: titres à garder avec l’élément suivant (défaut : h1-h4, .ch-n),
   *   maxScale (défaut 1.8), quality JPEG (défaut 0.8),
   *   footerLeft: texte du pied de page (ASCII ou Latin-1),
   *   fileName, title, subject, author,
   *   onProgress(p) : 0..100
   * } → renvoie { name, pages }
   */
  async function render(opts) {
    const vendor = opts.vendor || "vendor/";
    await loadScript(vendor + "html2canvas.min.js");
    await loadScript(vendor + "jspdf.umd.min.js");
    const { jsPDF } = window.jspdf;
    const box = opts.box;
    await new Promise((r) => setTimeout(r, 80)); // mise en page de la copie

    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const PW = 210, PH = 297, M = 12, FOOT = 10;
    const CW = PW - 2 * M, CH = PH - M - FOOT - M;
    const boxRect = box.getBoundingClientRect();
    const mmPerPx = CW / boxRect.width;
    const bg = opts.bg || [255, 255, 255];
    const bgHex = "#" + bg.map((v) => v.toString(16).padStart(2, "0")).join("");
    const paintBg = () => { doc.setFillColor(...bg); doc.rect(0, 0, PW, PH, "F"); };
    paintBg();

    const ATOMS = opts.atoms || DEFAULT_ATOMS;
    const KEEP = opts.keepWithNext || "h1, h2, h3, h4, .ch-n";
    const MAXS = opts.maxScale || 1.8, Q = opts.quality || 0.8;
    const sections = [...box.children].filter((el) => el.getBoundingClientRect().height > 1);
    const h2c = { backgroundColor: bgHex, logging: false, useCORS: true,
      ignoreElements: (e) => e.classList && (e.classList.contains("screen") || e.id === "share-modal" || e.id === "pdf-toast") };
    let y = M, prevBottom = null;
    const newPage = () => { doc.addPage(); paintBg(); y = M; };

    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      const sr = sec.getBoundingClientRect();
      const hPx = sr.height, wPx = sr.width, hMm = hPx * mmPerPx;
      // échelle limitée pour rester sous la taille d’image maximale des téléphones
      const scale = Math.max(1, Math.min(MAXS, Math.sqrt(14e6 / (wPx * hPx))));
      const canvas = await window.html2canvas(sec, { ...h2c, scale });
      const k = canvas.height / hPx;
      const atoms = [...sec.querySelectorAll(ATOMS)].map((a) => { const r = a.getBoundingClientRect(); return [r.top - sr.top, r.bottom - sr.top]; }).filter(([t, b]) => b - t > 0.5);
      // un titre reste collé au début de ce qui le suit (jamais seul en bas de page)
      sec.querySelectorAll(KEEP).forEach((h) => {
        const next = h.nextElementSibling; if (!next) return;
        const hr = h.getBoundingClientRect(), nr = next.getBoundingClientRect();
        if (nr.height > 0) atoms.push([hr.top - sr.top, Math.min(nr.bottom, nr.top + 60) - sr.top]);
      });
      const safe = (c) => atoms.every(([t, b]) => !(t < c - 1 && b > c + 1));
      const cands = [...new Set(atoms.flatMap(([t, b]) => [t - 3, b + 3]))].filter((c) => c > 0 && c < hPx).sort((a, b) => a - b);
      const links = [...sec.querySelectorAll("a[href]")].map((a) => { const r = a.getBoundingClientRect(); return { t: r.top - sr.top, l: r.left - sr.left, w: r.width, h: r.height, url: new URL(a.getAttribute("href"), location.href).href }; });
      const x = M + (sr.left - boxRect.left) * mmPerPx, wMm = wPx * mmPerPx;

      if (prevBottom !== null) y += Math.min(8, Math.max(3, (sr.top - prevBottom) * mmPerPx));
      prevBottom = sr.bottom;
      if (opts.breakBefore && sec.matches(opts.breakBefore) && y > M + 0.5) newPage();
      if (y > M + CH - 15) newPage();

      let start = 0;
      while (start < hPx - 0.5) {
        const roomMm = M + CH - y, roomPx = roomMm / mmPerPx;
        let end;
        if (hPx - start <= roomPx) end = hPx;
        else if (start === 0 && hMm <= CH && roomMm < Math.min(hMm * 0.5, 90) && y > M + 0.5) { newPage(); continue; } // section courte : gardée entière
        else {
          const c = cands.filter((c) => c > start + 20 && c <= start + roomPx && safe(c)).pop();
          if (c) end = c;
          else if (y > M + 0.5) { newPage(); continue; }
          else end = start + roomPx; // un seul élément plus haut qu’une page : coupe franche
        }
        const part = document.createElement("canvas");
        part.width = canvas.width; part.height = Math.max(1, Math.round((end - start) * k));
        part.getContext("2d").drawImage(canvas, 0, Math.round(start * k), canvas.width, part.height, 0, 0, canvas.width, part.height);
        const sliceMm = (end - start) * mmPerPx;
        doc.addImage(part.toDataURL("image/jpeg", Q), "JPEG", x, y, wMm, sliceMm, undefined, "FAST");
        links.filter((l) => l.t >= start - 1 && l.t + l.h <= end + 1).forEach((l) =>
          doc.link(x + l.l * mmPerPx, y + (l.t - start) * mmPerPx, l.w * mmPerPx, l.h * mmPerPx, { url: l.url }));
        y += sliceMm; start = end;
        if (start < hPx - 0.5) newPage();
      }
      if (opts.onProgress) opts.onProgress(Math.round(((i + 1) / sections.length) * 95));
    }

    // pied de page
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
      doc.setPage(p);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(122, 132, 155);
      if (opts.footerLeft) doc.text(opts.footerLeft, M, PH - 7);
      doc.text(`Page ${p} / ${n}`, PW - M, PH - 7, { align: "right" });
    }
    doc.setProperties({ title: opts.title || "", subject: opts.subject || "", author: opts.author || "" });
    doc.save(opts.fileName);
    if (opts.onProgress) opts.onProgress(100);
    return { name: opts.fileName, pages: n };
  }

  const whereText = (name, pages) =>
    `<b>✓ Votre PDF a été téléchargé</b> (${pages} pages)<br>Fichier : <code>${name}</code><br>Vous le trouverez dans le dossier <b>Téléchargements</b> de votre appareil. Sur iPhone : app <b>Fichiers</b> › Téléchargements. Sur Android : app <b>Fichiers</b> ou <b>Téléchargements</b>.`;

  window.PDFExport = { render, toast, slug, whereText, loadScript };
})();
