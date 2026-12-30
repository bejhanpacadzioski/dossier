// Dokumente, deren Seiten in verschiedenen Uploads liegen: Gegenstück finden und in der richtigen Reihenfolge zusammenfügen
import * as pdf from "./pdf.js";
import { dokumentAuslesen, dateiErsetzen } from "./import.js";

const kennung = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Zuerst zählt, was die KI beim Auslesen verknüpft hat. Sonst passen Seitenzahlen und mindestens ein eindeutiges Merkmal.
export function gegenstueck(S, d) {
  const frei = (x) => x.id !== d.id && !x.geloescht_am && x.status !== "analyse" && !(d.nicht_zu ?? []).includes(x.id) && !(x.nicht_zu ?? []).includes(d.id);
  const direkt = S.dokumente.find((x) => frei(x) && (x.id === d.gehoert_zu || x.gehoert_zu === d.id));
  if (direkt) return direkt;
  if (!d.unvollstaendig || !d.blatt_von) return null;
  const l = S.dokumente.filter((x) => frei(x) && x.unvollstaendig && x.blatt_von && (x.blatt_bis + 1 === d.blatt_von || d.blatt_bis + 1 === x.blatt_von)
    && (!x.blatt_total || !d.blatt_total || x.blatt_total === d.blatt_total)
    && ((d.nummer && kennung(x.nummer) === kennung(d.nummer)) || (d.absender && kennung(x.absender) === kennung(d.absender) && d.datum && x.datum === d.datum)));
  return l.length === 1 ? l[0] : null; // mehrere Möglichkeiten: lieber nichts vorschlagen
}

const zahlt = (d) => d.blatt_von && d.blatt_bis;
// Kommt a vor b?
function zuerst(a, b) {
  if (zahlt(a) && zahlt(b) && a.blatt_von !== b.blatt_von) return a.blatt_von < b.blatt_von;
  if (a.gehoert_zu === b.id) return a.gehoert_davor;
  if (b.gehoert_zu === a.id) return !b.gehoert_davor;
  return a.erstellt_am <= b.erstellt_am;
}
export const reihenfolge = (a, b) => (zuerst(a, b) ? [a, b] : [b, a]);

const spanne = (von, bis) => (von === bis ? `Seite ${von}` : `Seiten ${von} bis ${bis}`);
export const blattText = (d) => (zahlt(d) ? `${spanne(d.blatt_von, d.blatt_bis)}${d.blatt_total ? ` von ${d.blatt_total}` : ""}` : "");
export function fehltText(d) {
  const f = [];
  if (zahlt(d) && d.blatt_von > 1) f.push([1, d.blatt_von - 1]);
  if (zahlt(d) && d.blatt_total > d.blatt_bis) f.push([d.blatt_bis + 1, d.blatt_total]);
  if (!f.length) return "Bei diesem Dokument fehlen wohl Seiten.";
  const viele = f.length > 1 || f[0][0] !== f[0][1];
  return `Hier ${viele ? "fehlen" : "fehlt"} ${f.map(([a, b]) => (a === b ? spanne(a, b) : `die ${spanne(a, b)}`)).join(" und ")}${d.blatt_total ? ` von ${d.blatt_total}` : ""}.`;
}

// Hängt die Seiten von «zweit» hinter «erst». «erst» bleibt bestehen, «zweit» kommt in den Papierkorb.
export async function zusammenfuegen(app, erst, zweit) {
  const { daten, S } = app;
  const [a, b, ta, tb] = await Promise.all([daten.dateiLaden(erst.datei_pfad), daten.dateiLaden(zweit.datei_pfad), daten.volltext(erst.id), daten.volltext(zweit.id)]);
  let d = await dateiErsetzen(app, erst, await pdf.zusammen([new Uint8Array(a), new Uint8Array(b)]));
  // Trägt nur ein Teil Seitenzahlen, folgt die andere Zählung aus der Anzahl Seiten
  const total = erst.blatt_total ?? zweit.blatt_total;
  const von = erst.blatt_von ?? (zweit.blatt_von ? Math.max(1, zweit.blatt_von - erst.seiten) : null);
  const bis = Math.min(zweit.blatt_bis ?? (erst.blatt_bis ? erst.blatt_bis + zweit.seiten : Infinity), total ?? Infinity);
  const werte = {
    volltext: [ta, tb].filter(Boolean).join("\n\n"), blatt_von: von, blatt_bis: von && Number.isFinite(bis) ? bis : null, blatt_total: total,
    unvollstaendig: von > 1 || (total !== null && bis < total), gehoert_zu: null, gehoert_davor: false,
  };
  const geprueft = erst.status === "abgelegt";
  if (geprueft) {
    // Geprüfte Angaben bleiben, die zweite Seite füllt nur Lücken
    for (const k of ["absender", "nummer", "datum", "betrag", "bezahlt_am", "steuerjahr", "vertrag_id", "original_ort"]) if ((erst[k] === null || erst[k] === "") && zweit[k] !== null && zweit[k] !== "") werte[k] = zweit[k];
    for (const k of ["personen", "immobilien"]) if (!erst[k].length && zweit[k].length) werte[k] = zweit[k];
    werte.tags = [...new Set([...erst.tags, ...zweit.tags])].slice(0, 8);
    werte.extras = { ...zweit.extras, ...erst.extras };
    werte.original_noetig = erst.original_noetig || zweit.original_noetig;
    for (const k of ["zusammenfassung", "notiz"]) werte[k] = [...new Set([erst[k], zweit[k]])].filter(Boolean).join(" ").slice(0, 1000);
    for (const f of S.fristen.filter((x) => x.dokument_id === zweit.id)) app.uebernehmen("fristen", await daten.aendern("fristen", f.id, { dokument_id: erst.id }));
  }
  d = await daten.aendern("dokumente", erst.id, werte);
  app.uebernehmen("dokumente", d);
  // Weitere Teile, die auf das weggelegte Blatt zeigten, gehören jetzt zum zusammengefügten Dokument
  for (const x of S.dokumente.filter((y) => y.gehoert_zu === zweit.id && y.id !== erst.id)) app.uebernehmen("dokumente", await daten.aendern("dokumente", x.id, { gehoert_zu: erst.id }));
  app.uebernehmen("dokumente", await daten.aendern("dokumente", zweit.id, { geloescht_am: new Date().toISOString(), gehoert_zu: null }));
  if (!geprueft) dokumentAuslesen(app, erst.id).catch(() => {});
  return d;
}

// «Gehört nicht zusammen» gilt für beide Richtungen und wird nicht wieder vorgeschlagen
export async function trennenLassen(app, d, x) {
  const neu = await app.sichern("dokumente", d.id, { gehoert_zu: d.gehoert_zu === x.id ? null : d.gehoert_zu, nicht_zu: [...new Set([...(d.nicht_zu ?? []), x.id])] });
  if (x.gehoert_zu === d.id) await app.sichern("dokumente", x.id, { gehoert_zu: null });
  return neu;
}
