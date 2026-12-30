import { h, icon, leeren, relativ, tageBis, mz, geld, zahl } from "./hilf.js";
import { termine, kostenJahr, farbeVon, dokZeile, leer, kopf } from "./app.js";

export const fristZeile = (app, t, erledigen) => {
  const ziel = t.dokument_id ? `#/dokument/${t.dokument_id}` : t.vertrag_id ? `#/vertrag/${t.vertrag_id}` : null;
  const tage = tageBis(t.datum), stufe = t.erledigt_am ? "" : tage < 0 ? "ueberfaellig" : tage <= 14 ? "bald" : "";
  return h("li", { class: `frist ${stufe} ${t.erledigt_am ? "erledigt" : ""}` },
    h("span", { class: "frist-datum" }, h("b", {}, t.datum.slice(8, 10) + "." + t.datum.slice(5, 7) + "."), h("small", {}, t.datum.slice(0, 4))),
    h(ziel ? "a" : "span", { class: "frist-text", href: ziel }, t.titel, h("small", {}, t.erledigt_am ? "erledigt" : relativ(t.datum))),
    erledigen && t.frist && app.darf() && h("button", { class: "knopf-icon rund", "aria-label": `«${t.titel}» als erledigt markieren`, title: "Erledigt", onclick: () => erledigen(t.frist) }, icon("haken")));
};

// Das Regal: jede Person und jede Immobilie ist ein Ordner. Die Dicke zeigt, wie viel drin ist.
function regal(app) {
  const { S } = app, d = app.aktive();
  const ordner = [
    ...S.personen.map((p) => ({ name: p.name, farbe: farbeVon(p), n: d.filter((x) => x.personen.includes(p.id)).length, ziel: `person=${p.id}` })),
    S.personen.length > 1 && { name: "Gemeinsam", farbe: "var(--o-schwarz)", n: d.filter((x) => x.personen.length > 1).length, ziel: "person=gemeinsam" },
    ...S.immobilien.map((i) => ({ name: i.name, farbe: farbeVon(i), n: d.filter((x) => x.immobilien.includes(i.id)).length, ziel: `immobilie=${i.id}`, haus: true })),
  ].filter(Boolean);
  if (!ordner.length) return null;
  const max = Math.max(1, ...ordner.map((o) => o.n));
  return h("section", { class: "regal", "aria-label": "Ordner" }, h("div", { class: "bretter" }, ordner.map((o) =>
    h("a", { class: `ordner ${o.haus ? "haus" : ""}`, href: `#/dokumente?${o.ziel}`, style: { "--farbe": o.farbe, "flex-grow": (1 + (o.n / max) * 0.9).toFixed(2) }, "aria-label": `${o.name}, ${mz(o.n, "Dokument", "Dokumente")}` },
      h("span", { class: "etikett" }, h("span", {}, o.name)), h("span", { class: "anzahl" }, o.n), h("i", { class: "griff" })))));
}

export function uebersicht(app) {
  const { S } = app;
  const el = h("div", { class: "uebersicht" });
  const eingabe = h("input", { type: "search", name: "q", placeholder: "Was suchst du?", "aria-label": "Archiv durchsuchen", enterkeyhint: "search", autocomplete: "off" });
  const form = h("form", { class: "suchfeld gross", role: "search", onsubmit: (e) => {
    e.preventDefault();
    const q = eingabe.value.trim();
    if (q) app.gehe(`#/${/\?$/.test(q) ? "frage?f" : "dokumente?q"}=${encodeURIComponent(q)}`);
  } }, icon("suche"), eingabe, h("button", { class: "knopf knopf-haupt" }, "Suchen"));
  const rest = h("div", {});
  const zeichnen = () => {
    const pr = app.zuPruefen(), fertig = pr.filter((d) => d.status !== "analyse").length;
    const naechste = termine(S, 90).slice(0, 5), aktiv = S.vertraege.filter((v) => v.status !== "beendet"), kosten = aktiv.reduce((s, v) => s + kostenJahr(v), 0);
    const neu = app.aktive().filter((d) => d.status === "abgelegt").sort((a, b) => (a.erstellt_am < b.erstellt_am ? 1 : -1)).slice(0, 5);
    const jahr = new Date().getFullYear(), sj = new Date().getMonth() < 9 ? jahr - 1 : jahr;
    leeren(rest,
      pr.length > 0 && h("a", { class: "pruef-hinweis", href: "#/pruefen" }, h("b", {}, fertig ? `${mz(fertig, "Dokument", "Dokumente")} prüfen` : `${mz(pr.length, "Dokument wird", "Dokumente werden")} ausgelesen`), icon("weiter")),
      regal(app),
      !app.aktive().length && !app.alles() && !app.darf() ? leer("Noch nichts freigegeben", "Ein Admin bestimmt unter Einstellungen, Konten, welche Unterlagen du siehst.") : !app.aktive().length && leer("Noch keine Dokumente", "Scanne einen Stapel als ein PDF und lade ihn hoch. Trennen, benennen und einordnen passiert von selbst.", app.darf() && h("a", { class: "knopf knopf-haupt", href: "#/hinzufuegen" }, "Dokumente hinzufügen")),
      h("div", { class: "zwei-spalten" },
        h("section", {}, h("h2", {}, h("a", { href: "#/fristen" }, "Als Nächstes")), naechste.length ? h("ul", { class: "liste" }, naechste.map((t) => fristZeile(app, t, async (f) => { await app.sichern("fristen", f.id, { erledigt_am: new Date().toISOString() }); })))
          : h("p", { class: "leise" }, "In den nächsten drei Monaten steht nichts an.")),
        h("section", {}, h("h2", {}, h("a", { href: "#/dokumente" }, "Zuletzt abgelegt")), neu.length ? h("div", { class: "liste" }, neu.map((d) => dokZeile(S, d))) : h("p", { class: "leise" }, "Hier erscheinen die neusten Dokumente."))),
      (aktiv.length > 0 || app.aktive().some((d) => d.steuerjahr === sj)) && h("div", { class: "kennzeilen" },
        aktiv.length > 0 && h("a", { href: "#/vertraege" }, h("span", {}, `${mz(aktiv.length, "laufender Vertrag", "laufende Verträge")}`), h("b", {}, `CHF ${zahl(kosten, 0)} pro Jahr`)),
        h("a", { href: `#/steuern?jahr=${sj}` }, h("span", {}, `Steuern ${sj}`), h("b", {}, mz(app.aktive().filter((d) => d.steuerjahr === sj).length, "Beleg", "Belege")))));
  };
  el.append(...[h("h1", { class: "nur-klein" }, S.haushalt.name), form, rest, app.daten.demo && h("p", { class: "leise klein nur-klein" }, "Demo mit erfundenen Personen, Firmen und Dokumenten")].filter(Boolean));
  zeichnen();
  el.auffrischen = zeichnen;
  return el;
}

export function fragen(app, _, p) {
  const f = p.get("f") || "", { S } = app;
  const eingabe = h("input", { type: "search", value: f, "aria-label": "Frage ans Archiv", placeholder: "Wann läuft die Hausratversicherung ab?", enterkeyhint: "send" });
  const aus = h("div", { "aria-live": "polite" });
  const el = h("div", { class: "frage-seite" }, kopf("Archiv fragen"),
    h("form", { class: "suchfeld gross", onsubmit: (e) => { e.preventDefault(); const q = eingabe.value.trim(); if (q) app.gehe(`#/frage?f=${encodeURIComponent(q)}`); } }, icon("frage"), eingabe, h("button", { class: "knopf knopf-haupt" }, "Fragen")), aus);
  if (f) {
    leeren(aus, h("p", { class: "denkt" }, "Dokumente werden gelesen"));
    app.daten.ki("frage", { frage: f }).then((r) => {
      const quellen = r.quellen.map((i) => S.dokumente.find((d) => d.id === i)).filter(Boolean);
      leeren(aus, h("div", { class: "antwort" }, r.antwort.split(/\n+/).map((a) => h("p", {}, a))),
        quellen.length > 0 && h("section", {}, h("h2", {}, "Gefunden in"), h("div", { class: "liste" }, quellen.map((d) => dokZeile(S, d)))),
        h("p", {}, h("a", { href: `#/dokumente?q=${encodeURIComponent(f.replace(/\?/g, ""))}` }, "Stattdessen nach diesen Wörtern suchen")));
    }).catch((x) => leeren(aus, h("p", { class: "fehler" }, x.message)));
  } else leeren(aus, h("div", { class: "beispiele" }, ["Wann läuft die Hausratversicherung ab?", "Wie viel haben wir letztes Jahr für Heizöl bezahlt?", "Haben wir auf der Waschmaschine noch Garantie?", "Wo liegt das Original vom Mietvertrag?"].map((b) => h("a", { href: `#/frage?f=${encodeURIComponent(b)}` }, b))));
  return el;
}
