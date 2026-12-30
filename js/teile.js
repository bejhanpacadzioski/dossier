// Dokumente, deren Seiten in verschiedenen Uploads liegen: Gegenstück finden und in der richtigen Reihenfolge zusammenfügen
import * as pdf from "./pdf.js";
import { dokumentAuslesen, dateiErsetzen } from "./import.js";

const kennung = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

const zahlt = (d) => d.blatt_von && d.blatt_bis;
const frei = (d, x) => x.id !== d.id && !x.geloescht_am && x.status !== "analyse" && !(d.nicht_zu ?? []).includes(x.id) && !(x.nicht_zu ?? []).includes(d.id);

// Blätter derselben Sendung ohne Seitenzahlen, zum Beispiel Prämienrechnung und Beiblatt zur gleichen Police.
// Haben beide einen Betrag, sind es zwei eigenständige Dokumente (Steuerrechnungen tragen alle dieselbe Registernummer).
const gleicherAbsender = (a, b) => { const x = kennung(a.absender), y = kennung(b.absender); return x.length > 2 && y.length > 2 && (x.includes(y) || y.includes(x)); };
const vertraeglich = (a, b) => !(zahlt(a) && zahlt(b)) && (a.betrag === null || b.betrag === null) && kennung(a.titel) !== kennung(b.titel);
const gleicheNummer = (a, b) => kennung(a.nummer).length > 3 && kennung(a.nummer) === kennung(b.nummer);
const gleicheSendung = (a, b) => vertraeglich(a, b) && gleicherAbsender(a, b) && !!a.datum && a.datum === b.datum;

// Zuerst zählt, was beim Auslesen verknüpft wurde, dann passende Seitenzahlen, dann dieselbe Sendung
export function gegenstueck(S, d) {
  const direkt = S.dokumente.find((x) => frei(d, x) && (x.id === d.gehoert_zu || x.gehoert_zu === d.id));
  if (direkt) return direkt;
  return nachSeiten(S, d) ?? nachSendung(S, d);
}
function nachSendung(S, d) {
  const l = S.dokumente.filter((x) => frei(d, x) && gleicheNummer(d, x) && gleicheSendung(d, x));
  // Das Hauptdokument zuerst: mit Betrag, dann abgelegt, dann das älteste
  if (l.length) return l.sort((a, b) => (a.betrag === null) - (b.betrag === null) || (b.status === "abgelegt") - (a.status === "abgelegt") || (a.erstellt_am < b.erstellt_am ? -1 : 1))[0];
  // Ein Folgeblatt ohne Datum: nur, wenn genau ein Dokument dieselbe Nummer trägt
  const o = S.dokumente.filter((x) => frei(d, x) && gleicheNummer(d, x) && vertraeglich(d, x) && !d.datum !== !x.datum && (!d.absender || !x.absender || gleicherAbsender(d, x)));
  return o.length === 1 ? o[0] : null;
}
function nachSeiten(S, d) {
  if (!d.unvollstaendig || !d.blatt_von) return null;
  const l = S.dokumente.filter((x) => frei(d, x) && x.unvollstaendig && x.blatt_von && (x.blatt_bis + 1 === d.blatt_von || d.blatt_bis + 1 === x.blatt_von)
    && (!x.blatt_total || !d.blatt_total || x.blatt_total === d.blatt_total)
    && ((d.nummer && kennung(x.nummer) === kennung(d.nummer)) || (d.absender && kennung(x.absender) === kennung(d.absender) && d.datum && x.datum === d.datum)));
  return l.length === 1 ? l[0] : null; // mehrere Möglichkeiten: lieber nichts vorschlagen
}

// Nach dem Auslesen: Verknüpfung speichern. Trägt das Blatt eine andere Nummer, hilft der Text (Policennummer hier, Rechnungsnummer dort).
export async function verknuepfen(app, id) {
  const { S, daten } = app, d = S.dokumente.find((x) => x.id === id);
  if (!d || d.status !== "pruefen") return;
  let x = gegenstueck(S, d);
  if (!x) {
    const l = S.dokumente.filter((y) => frei(d, y) && gleicheSendung(d, y)).slice(0, 6);
    if (!l.length) return;
    const drin = (t, nr) => kennung(nr).length > 5 && kennung(t).includes(kennung(nr)), text = await daten.volltext(id);
    for (const y of l) if (drin(text, y.nummer) || drin(await daten.volltext(y.id), d.nummer)) { x = y; break; }
  }
  if (!x || d.gehoert_zu === x.id || x.gehoert_zu === id) return;
  app.uebernehmen("dokumente", await daten.aendern("dokumente", id, { gehoert_zu: x.id, gehoert_davor: zuerst(d, x) }));
}
export const grund = (a, b) => (gleicheSendung(a, b) ? `Gleicher Absender${gleicheNummer(a, b) ? ", gleiches Datum und gleiche Nummer" : " und gleiches Datum"}.` : gleicheNummer(a, b) ? "Gleiche Nummer." : "");

// Kommt a vor b?
function zuerst(a, b) {
  if (zahlt(a) && zahlt(b) && a.blatt_von !== b.blatt_von) return a.blatt_von < b.blatt_von;
  if (a.gehoert_zu === b.id) return a.gehoert_davor;
  if (b.gehoert_zu === a.id) return !b.gehoert_davor;
  if ((a.betrag === null) !== (b.betrag === null)) return a.betrag !== null; // zuerst die Rechnung, dann das Beiblatt
  return a.erstellt_am <= b.erstellt_am;
}
export const reihenfolge = (a, b) => (zuerst(a, b) ? [a, b] : [b, a]);
export const beideGezaehlt = (a, b) => !!(zahlt(a) && zahlt(b));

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

// Bestehen bleibt das erste Dokument, ausser nur das zweite ist schon geprüft
export const bleibend = (erst, zweit) => (zweit.status === "abgelegt" && erst.status !== "abgelegt" ? zweit : erst);

// Hängt die Seiten von «zweit» hinter «erst». Eines bleibt bestehen, das andere kommt in den Papierkorb.
export async function zusammenfuegen(app, erst, zweit) {
  const { daten, S } = app, haupt = bleibend(erst, zweit), weg = haupt === erst ? zweit : erst;
  const [a, b, ta, tb] = await Promise.all([daten.dateiLaden(erst.datei_pfad), daten.dateiLaden(zweit.datei_pfad), daten.volltext(erst.id), daten.volltext(zweit.id)]);
  let d = await dateiErsetzen(app, haupt, await pdf.zusammen([new Uint8Array(a), new Uint8Array(b)]));
  // Trägt nur ein Teil Seitenzahlen, folgt die andere Zählung aus der Anzahl Seiten
  const total = erst.blatt_total ?? zweit.blatt_total;
  const von = erst.blatt_von ?? (zweit.blatt_von ? Math.max(1, zweit.blatt_von - erst.seiten) : null);
  const bis = Math.min(zweit.blatt_bis ?? (erst.blatt_bis ? erst.blatt_bis + zweit.seiten : Infinity), total ?? Infinity);
  const werte = {
    volltext: [ta, tb].filter(Boolean).join("\n\n"), blatt_von: von, blatt_bis: von && Number.isFinite(bis) ? bis : null, blatt_total: total,
    unvollstaendig: von > 1 || (total !== null && bis < total), gehoert_zu: null, gehoert_davor: false,
  };
  const geprueft = haupt.status === "abgelegt";
  if (geprueft) {
    // Geprüfte Angaben bleiben, das andere Dokument füllt nur Lücken
    for (const k of ["absender", "nummer", "datum", "betrag", "bezahlt_am", "steuerjahr", "vertrag_id", "original_ort"]) if ((haupt[k] === null || haupt[k] === "") && weg[k] !== null && weg[k] !== "") werte[k] = weg[k];
    for (const k of ["personen", "immobilien"]) if (!haupt[k].length && weg[k].length) werte[k] = weg[k];
    werte.tags = [...new Set([...haupt.tags, ...weg.tags])].slice(0, 8);
    werte.extras = { ...weg.extras, ...haupt.extras };
    werte.original_noetig = haupt.original_noetig || weg.original_noetig;
    for (const k of ["zusammenfassung", "notiz"]) werte[k] = [...new Set([haupt[k], weg[k]])].filter(Boolean).join(" ").slice(0, 1000);
    for (const f of S.fristen.filter((x) => x.dokument_id === weg.id)) app.uebernehmen("fristen", await daten.aendern("fristen", f.id, { dokument_id: haupt.id }));
  }
  d = await daten.aendern("dokumente", haupt.id, werte);
  app.uebernehmen("dokumente", d);
  // Weitere Teile, die auf das weggelegte Blatt zeigten, gehören jetzt zum zusammengefügten Dokument
  for (const x of S.dokumente.filter((y) => y.gehoert_zu === weg.id && y.id !== haupt.id)) app.uebernehmen("dokumente", await daten.aendern("dokumente", x.id, { gehoert_zu: haupt.id }));
  app.uebernehmen("dokumente", await daten.aendern("dokumente", weg.id, { geloescht_am: new Date().toISOString(), gehoert_zu: null }));
  if (!geprueft) dokumentAuslesen(app, haupt.id).catch(() => {});
  return d;
}

// «Gehört nicht zusammen» gilt für beide Richtungen und wird nicht wieder vorgeschlagen
export async function trennenLassen(app, d, x) {
  const neu = await app.sichern("dokumente", d.id, { gehoert_zu: d.gehoert_zu === x.id ? null : d.gehoert_zu, nicht_zu: [...new Set([...(d.nicht_zu ?? []), x.id])] });
  if (x.gehoert_zu === d.id) await app.sichern("dokumente", x.id, { gehoert_zu: null });
  return neu;
}
