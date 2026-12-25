import { h, icon, leeren, mz, melden, mb } from "./hilf.js";
import * as einlesen from "./import.js";
import { kopf, feld, leer, dokZeile } from "./app.js";

export function hinzufuegen(app, _, p) {
  const { S } = app;
  if (!app.darf()) return leer("Nur lesen", "Dein Konto darf Dokumente ansehen, aber keine hinzufügen.");
  let teile = [];
  const vorschau = h("div", {}), schlange = h("div", { "aria-live": "polite" });
  const ort = h("input", { list: "ort-liste2", placeholder: "z. B. Ordner 3" }), privat = h("input", { type: "checkbox" });

  const nehmen = async (dateien) => {
    if (!dateien.length) return;
    leeren(vorschau, h("p", { class: "denkt" }, "Dateien werden geöffnet"));
    try { teile = teile.concat((await einlesen.vorbereiten([...dateien])).map((t) => ({ ...t, trennen: t.seiten > 1 }))); } catch (f) { melden(f.message); }
    zeichnen();
  };
  const auswahl = (eig) => h("input", { type: "file", hidden: true, ...eig, onchange: (e) => { nehmen(e.target.files); e.target.value = ""; } });
  const datei = auswahl({ accept: "application/pdf,image/*", multiple: true }), kamera = auswahl({ accept: "image/*", capture: "environment" });

  function zeichnen() {
    if (!teile.length) return leeren(vorschau);
    leeren(vorschau, h("div", { class: "wartend" },
      teile.map((t) => h("div", { class: "wartend-zeile" }, h("div", {}, h("b", {}, t.name), h("small", {}, `${mz(t.seiten, "Seite", "Seiten")}, ${mb(t.bytes.length)}`)),
        t.seiten > 1 && h("label", { class: "haken-zeile" }, h("input", { type: "checkbox", checked: t.trennen, onchange: (e) => { t.trennen = e.target.checked; } }), h("span", {}, "Enthält mehrere Dokumente", h("small", {}, "Leere Seiten werden entfernt"))),
        h("button", { class: "knopf-icon", "aria-label": `«${t.name}» entfernen`, onclick: () => { teile = teile.filter((x) => x !== t); zeichnen(); } }, icon("zu")))),
      h("div", { class: "paar" }, feld("Wo liegt das Papier?", ort, { hilfe: "Gilt für alle Dokumente aus diesem Scan" }), h("label", { class: "haken-zeile" }, privat, h("span", {}, "Nur für mich sichtbar"))),
      h("datalist", { id: "ort-liste2" }, [...new Set(S.dokumente.map((x) => x.original_ort).filter(Boolean))].map((x) => h("option", { value: x }))),
      h("div", { class: "reihe" }, h("button", { class: "knopf knopf-haupt", onclick: () => {
        for (const t of teile) einlesen.starten(app, t, { trennen: t.trennen, original_ort: ort.value.trim(), sichtbarkeit: privat.checked ? "privat" : "familie" });
        teile = []; zeichnen(); auftraege();
      } }, teile.length > 1 ? `${teile.length} Dateien einlesen` : "Einlesen"), teile.some((t) => t.fotos) && h("button", { class: "knopf", onclick: () => kamera.click() }, "Weitere Seite fotografieren"))));
    // Mehrere Fotos nacheinander gehören zum selben Stapel
    const fotos = teile.filter((t) => t.fotos);
    if (fotos.length > 1) verbinden(fotos);
  }
  async function verbinden(fotos) {
    const { zusammen } = await import("./pdf.js");
    const bytes = await zusammen(fotos.map((t) => t.bytes)), seiten = fotos.reduce((s, t) => s + t.seiten, 0);
    teile = [...teile.filter((t) => !t.fotos), { ...fotos[0], bytes, seiten, name: `${seiten} Fotos`, trennen: true }];
    zeichnen();
  }

  function auftraege() {
    const l = einlesen.lauf.auftraege;
    leeren(schlange, l.length > 0 && h("section", {}, h("h2", {}, "Einlesen"), l.map((a) => {
      const doks = a.dokumente.map((i) => S.dokumente.find((d) => d.id === i)).filter((d) => d && !d.geloescht_am), offen = doks.filter((d) => d.status === "analyse").length;
      const anteil = a.zustand === "fertig" ? 1 : (a.seite / a.seiten) * 0.6 + (doks.length ? ((doks.length - offen) / doks.length) * 0.4 * (a.seite / a.seiten || (a.opt.trennen ? 0 : 1)) : 0);
      return h("div", { class: `auftrag ${a.zustand}` },
        h("div", { class: "auftrag-kopf" }, h("b", {}, a.name), h("span", { class: "leise" }, a.zustand === "laeuft" ? `${a.text}${doks.length ? `, ${doks.length} gefunden` : ""}` : a.zustand === "fertig" ? `${mz(doks.length, "Dokument", "Dokumente")} erkannt${a.leer ? `, ${mz(a.leer, "leere Seite", "leere Seiten")} entfernt` : ""}` : "")),
        a.zustand === "laeuft" && h("progress", { max: 1, value: Math.max(0.03, anteil), "aria-label": "Fortschritt" }),
        a.zustand === "laeuft" && a.fortgesetzt > 0 && h("p", { class: "leise" }, `Diese Datei wurde früher unterbrochen. Es geht bei Seite ${a.fortgesetzt} weiter.`),
        a.zustand === "doppelt" && h("div", { class: "banner gelb" }, h("p", {}, "Diese Datei hast du schon einmal eingelesen."), h("button", { class: "knopf", onclick: () => { a.trotzdem = true; einlesen.nochmals(app, a); } }, "Trotzdem einlesen"), h("button", { class: "knopf-text", onclick: () => { einlesen.lauf.auftraege = l.filter((x) => x !== a); auftraege(); } }, "Verwerfen")),
        a.zustand === "fehler" && h("div", { class: "banner rot" }, h("p", {}, a.fehler), h("button", { class: "knopf", onclick: () => einlesen.nochmals(app, a) }, "Fortsetzen")),
        doks.length > 0 && h("div", { class: "liste" }, doks.map((d) => (d.status === "analyse" ? h("div", { class: "dok-zeile wartet" }, h("span", { class: "dok-titel" }, "Wird ausgelesen"), h("span", { class: "dok-neben" }, mz(d.seiten, "Seite", "Seiten"))) : dokZeile(S, d)))),
        a.zustand === "fertig" && doks.some((d) => d.status !== "abgelegt") && h("a", { class: "knopf knopf-haupt", href: "#/pruefen" }, "Jetzt prüfen"));
    })));
  }

  const el = h("div", { class: "hinzufuegen" }, kopf("Dokumente hinzufügen"), datei, kamera,
    h("div", { class: "ablage" }, h("p", {}, h("b", {}, "Scan hierher ziehen oder auswählen"), h("br"), "Ein ganzer Stapel in einem PDF ist in Ordnung. Trennblätter brauchst du nicht."),
      h("div", { class: "reihe" }, h("button", { class: "knopf knopf-haupt", onclick: () => datei.click() }, "Dateien wählen"), h("button", { class: "knopf nur-klein", onclick: () => kamera.click() }, icon("kamera"), "Fotografieren"),
        app.daten.demo && h("button", { class: "knopf", onclick: async () => nehmen([await app.daten.beispielStapel()]) }, "Beispiel-Stapel nehmen"))),
    vorschau, schlange,
    h("details", { class: "tipps" }, h("summary", {}, "Tipps zum Scannen"), h("ul", {}, h("li", {}, "300 dpi und Graustufen oder Farbe. Das ergibt gut lesbare und nicht zu grosse Dateien."), h("li", {}, "Beidseitig scannen. Leere Rückseiten entfernt die App."), h("li", {}, "Heftklammern entfernen und Quittungen auf ein Blatt kleben."), h("li", {}, "Bis etwa 100 Seiten pro Datei. Bricht das Einlesen ab, wähle dieselbe Datei nochmals, dann geht es dort weiter."))));
  auftraege();
  el.auffrischen = auftraege;
  if (app.abgelegt) { const d = app.abgelegt; app.abgelegt = null; nehmen(d); }
  if (p.get("geteilt")) (async () => {
    const c = await caches.open("dossier-geteilt"), dateien = [];
    for (const k of await c.keys()) { const r = await c.match(k); dateien.push(new File([await r.blob()], decodeURIComponent(r.headers.get("x-name") || "Geteilt.pdf"), { type: r.headers.get("content-type") })); await c.delete(k); }
    nehmen(dateien);
  })().catch(() => {});
  return el;
}
