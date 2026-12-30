// Steuermappe: alle Belege eines Jahres und was im Vergleich zum Vorjahr noch fehlt
import { h, icon, mz, zahl, glatt } from "./hilf.js";
import { kopf, leer, wahl, dokZeile, farbeVon } from "./app.js";
import { alsZip } from "./export.js";

export function fehlende(app, jahr) {
  const schl = (d) => [glatt(d.absender), d.typ, d.personen.join(), d.immobilien.join()].join("|");
  const da = new Set(app.aktive().filter((d) => d.steuerjahr === jahr).map(schl)), gesehen = new Set();
  // Einmalige Rechnungen kommen nicht jedes Jahr wieder, Ausweise und Bescheinigungen schon
  return app.aktive().filter((d) => d.steuerjahr === jahr - 1 && ["Lohnausweis", "Steuerbeleg", "Kontoauszug"].includes(d.typ) && !da.has(schl(d)) && !gesehen.has(schl(d)) && gesehen.add(schl(d)));
}

export function steuern(app, _, p) {
  const { S } = app, nun = new Date(), alle = app.aktive().filter((d) => d.steuerjahr);
  const jahre = [...new Set([...alle.map((d) => d.steuerjahr), nun.getFullYear(), nun.getFullYear() - 1])].sort((a, b) => b - a);
  const jahr = Number(p.get("jahr")) || (nun.getMonth() < 9 ? nun.getFullYear() - 1 : nun.getFullYear());
  const l = alle.filter((d) => d.steuerjahr === jahr).sort((a, b) => a.typ.localeCompare(b.typ, "de") || ((a.datum || "") < (b.datum || "") ? 1 : -1)), fehlt = fehlende(app, jahr);
  const bloecke = [
    ...S.immobilien.map((i) => [i, l.filter((d) => d.immobilien.includes(i.id))]),
    ...S.personen.map((x) => [x, l.filter((d) => !d.immobilien.length && d.personen.length === 1 && d.personen[0] === x.id)]),
    [{ name: "Gemeinsam oder ohne Zuordnung", farbe: "" }, l.filter((d) => !d.immobilien.length && d.personen.length !== 1)],
  ].filter(([, x]) => x.length);
  const el = h("div", { class: "steuer-seite" }, kopf("Steuern", wahl(jahre.map(String), String(jahr), (x) => app.gehe(`#/steuern?jahr=${x}`), { class: "filter an", "aria-label": "Steuerjahr" }), l.length > 0 && h("button", { class: "knopf knopf-haupt", onclick: () => alsZip(app, l, `Steuern-${jahr}`) }, icon("laden"), "Belege laden")),
    !l.length && leer(`Noch keine Belege für ${jahr}`, "Lohnausweise, Zinsausweise und Rechnungen für den Unterhalt landen beim Ablegen von selbst hier. Du kannst jedes Dokument auch selbst als steuerrelevant kennzeichnen."),
    fehlt.length > 0 && h("section", { class: "fehlt" }, h("h2", {}, `Aus ${jahr - 1} vorhanden, für ${jahr} noch nicht`), h("ul", {}, fehlt.map((d) => h("li", {}, h("a", { href: `#/dokument/${d.id}` }, `${d.titel}, ${d.absender}`), d.personen.length === 1 && ` (${app.name(d.personen[0])})`)))),
    bloecke.map(([z, x]) => h("section", {}, h("h2", { class: "mit-summe" }, h("span", { class: "titel-marke" }, z.farbe && h("i", { style: { background: farbeVon(z) } }), z.name), h("span", {}, mz(x.length, "Beleg", "Belege"))), h("div", { class: "liste" }, x.map((d) => dokZeile(S, d))))));
  return el;
}
