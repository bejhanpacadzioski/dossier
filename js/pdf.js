// PDF-Werkzeuge: anzeigen, trennen, zusammenfügen, drehen, Fotos umwandeln
import { h, icon } from "./hilf.js";

const { PDFDocument, degrees } = window.PDFLib;
const basis = new URL("../vendor/", import.meta.url).href;

let pdfjs;
async function leser() {
  if (!pdfjs) {
    pdfjs = await import("../vendor/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = basis + "pdf.worker.min.mjs";
  }
  return pdfjs;
}
// pdf.js übernimmt den Puffer, darum immer eine Kopie geben
export const oeffnen = async (bytes) => (await leser()).getDocument({
  data: new Uint8Array(bytes).slice(), wasmUrl: basis + "pdfjs-wasm/", standardFontDataUrl: basis + "pdfjs-fonts/", isEvalSupported: false,
}).promise;

export async function laden(bytes) {
  try { return await PDFDocument.load(bytes, { updateMetadata: false }); }
  catch (f) {
    throw new Error(/encrypt/i.test(f.message) ? "Dieses PDF ist mit einem Passwort geschützt. Speichere es ohne Passwort und lade es nochmals." : "Diese Datei ist kein lesbares PDF.");
  }
}

export async function auszug(quelle, seiten) {
  const neu = await PDFDocument.create();
  for (const s of await neu.copyPages(quelle, seiten.map((n) => n - 1))) neu.addPage(s);
  return neu.save();
}
export async function zusammen(teile) {
  const neu = await PDFDocument.create();
  for (const t of teile) {
    const q = await laden(t);
    for (const s of await neu.copyPages(q, q.getPageIndices())) neu.addPage(s);
  }
  return neu.save();
}
export async function drehen(bytes, seite, grad = 90) {
  const d = await laden(bytes), s = d.getPage(seite - 1);
  s.setRotation(degrees((s.getRotation().angle + grad) % 360));
  return d.save();
}

// Fotos werden auf eine vernünftige Grösse gebracht. Das spart Speicher und bleibt gut lesbar.
export async function ausBildern(dateien) {
  const d = await PDFDocument.create();
  for (const datei of dateien) {
    let bild;
    try { bild = await createImageBitmap(datei, { imageOrientation: "from-image" }); }
    catch { throw new Error(`«${datei.name}» lässt sich nicht öffnen. Unterstützt sind PDF, JPG, PNG und WebP.`); }
    const f = Math.min(1, 2400 / Math.max(bild.width, bild.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bild, 0, 0, c.width, c.height);
    const jpg = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    const b = await d.embedJpg(await jpg.arrayBuffer());
    const quer = c.width > c.height, [w, hh] = quer ? [842, 595] : [595, 842];
    const m = Math.min(w / c.width, hh / c.height);
    d.addPage([c.width * m, c.height * m]).drawImage(b, { x: 0, y: 0, width: c.width * m, height: c.height * m });
  }
  return d.save();
}

// Text, den der Scanner schon erkannt hat
export async function textebene(bytes) {
  const doc = await oeffnen(bytes);
  const seiten = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const t = await (await doc.getPage(n)).getTextContent();
    seiten.push(t.items.map((i) => i.str + (i.hasEOL ? "\n" : " ")).join("").replace(/(\p{Ll})-\s*\n\s*(\p{Ll})/gu, "$1$2").replace(/[ \t]+/g, " ").trim());
  }
  await doc.loadingTask.destroy();
  return seiten;
}

export async function pruefsumme(bytes) {
  const s = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Betrachter mit Seitenwerkzeugen. werkzeuge: { drehen(n), trennen(n), entfernen(n) }
export function betrachter(bytes, werkzeuge) {
  const el = h("div", { class: "betrachter" }, h("p", { class: "leise" }, "Wird geöffnet"));
  let doc, gross = false;
  const zeichnen = async (n, rahmen) => {
    const seite = await doc.getPage(n), breite = rahmen.clientWidth || 600;
    const v0 = seite.getViewport({ scale: 1 });
    const s = Math.min(3, (breite / v0.width) * Math.min(window.devicePixelRatio || 1, 2));
    const v = seite.getViewport({ scale: s });
    const c = h("canvas", { width: Math.round(v.width), height: Math.round(v.height), role: "img", "aria-label": `Seite ${n}` });
    await seite.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: v }).promise;
    rahmen.replaceChildren(c);
  };
  el.bereit = (async () => {
    try {
      doc = await oeffnen(bytes);
      const blaetter = [];
      const sicht = new IntersectionObserver((e) => e.forEach((x) => {
        if (x.isIntersecting && !x.target.dataset.da) {
          x.target.dataset.da = "1";
          zeichnen(Number(x.target.dataset.n), x.target).catch((f) => { x.target.textContent = "Diese Seite lässt sich nicht anzeigen."; console.error(f); });
        }
      }), { rootMargin: "600px" });
      for (let n = 1; n <= doc.numPages; n++) {
        const v = (await doc.getPage(n)).getViewport({ scale: 1 });
        const rahmen = h("div", { class: "seite", "data-n": n, style: { "aspect-ratio": `${v.width} / ${v.height}` }, title: "Vergrössern", onclick: () => {
          gross = !gross; el.classList.toggle("gross", gross);
          el.querySelectorAll(".seite").forEach((s) => { delete s.dataset.da; sicht.unobserve(s); sicht.observe(s); });
        } });
        const leiste = h("div", { class: "seiten-leiste" }, h("span", {}, `Seite ${n} von ${doc.numPages}`), werkzeuge && h("span", { class: "reihe" },
          h("button", { class: "knopf-icon", title: "Seite drehen", "aria-label": `Seite ${n} drehen`, onclick: () => werkzeuge.drehen(n) }, icon("drehen")),
          n > 1 && h("button", { class: "knopf-icon", title: "Ab hier ein eigenes Dokument", "aria-label": `Ab Seite ${n} trennen`, onclick: () => werkzeuge.trennen(n) }, icon("schere")),
          doc.numPages > 1 && h("button", { class: "knopf-icon", title: "Seite entfernen", "aria-label": `Seite ${n} entfernen`, onclick: () => werkzeuge.entfernen(n) }, icon("korb"))));
        blaetter.push(h("div", { class: "blatt-block" }, leiste, rahmen));
      }
      el.replaceChildren(...blaetter);
      el.querySelectorAll(".seite").forEach((s) => sicht.observe(s));
    } catch (f) {
      console.error(f);
      el.replaceChildren(h("p", { class: "leise" }, "Die Vorschau lässt sich nicht öffnen. Lade das PDF herunter, um es anzusehen."));
    }
  })();
  return el;
}
