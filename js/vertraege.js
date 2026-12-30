// Versicherungen, Mitgliedschaften, Abos und Verträge, dazu alle Fristen
import { h, icon, leeren, datum, geld, zahl, liesZahl, mz, melden, dialog, fragen, speichern, relativ, heute, glatt } from "./hilf.js";
import { ART, ARTEN, INTERVALL, FAKTOR, kuendigung, kostenJahr, termine, marken, chips, feld, gruppe, wahl, kopf, leer, dokZeile } from "./app.js";
import { fristZeile } from "./uebersicht.js";
import { fristDialog } from "./dokument.js";

export function vertraege(app, _, p) {
  const { S } = app, wer = p.get("wer") || "", alt = p.get("alt") === "1";
  const passt = (v) => !wer || (wer === "gemeinsam" ? v.personen.length > 1 : v.personen.includes(wer) || v.immobilien.includes(wer));
  const l = S.vertraege.filter(passt), aktiv = l.filter((v) => v.status !== "beendet"), beendet = l.filter((v) => v.status === "beendet");
  const summe = aktiv.reduce((s, v) => s + kostenJahr(v), 0);
  const opt = [["", "Alle"], ...S.personen.map((x) => [x.id, x.name]), ...(S.personen.length > 1 ? [["gemeinsam", "Gemeinsam"]] : []), ...S.immobilien.map((x) => [x.id, x.name])];
  const zeile = (v) => {
    const k = kuendigung(v);
    return h("a", { class: "vertrag-zeile", href: `#/vertrag/${v.id}` }, h("span", { class: "dok-titel" }, v.name, v.sichtbarkeit === "privat" && icon("schloss", { class: "ic klein" })), h("span", { class: "dok-neben" }, [v.anbieter, v.status === "gekuendigt" ? "gekündigt" + (v.ende ? ` auf ${datum(v.ende)}` : "") : k && v.kuendigungsfrist_monate !== null ? `kündbar bis ${datum(k.bis)}` : v.ende ? `bis ${datum(v.ende)}` : ""].filter(Boolean).join(", ")),
      marken(S, v), h("span", { class: "dok-betrag" }, v.betrag !== null && geld(v.betrag, v.waehrung), v.betrag !== null && h("small", {}, INTERVALL[v.intervall])));
  };
  return h("div", {}, kopf("Verträge", app.darf() && h("button", { class: "knopf", onclick: () => neu(app) }, icon("plus"), "Erfassen")),
    S.vertraege.length > 0 && h("div", { class: "filterleiste" }, wahl(opt, wer, (x) => app.gehe(`#/vertraege${x ? `?wer=${x}` : ""}`), { class: `filter ${wer ? "an" : ""}`, "aria-label": "Nach Person oder Immobilie filtern" }),
      h("span", { class: "summe" }, h("b", {}, `CHF ${zahl(summe, 0)}`), ` pro Jahr, CHF ${zahl(summe / 12, 0)} pro Monat`)),
    !l.length && leer("Noch keine Verträge", "Versicherungen, Abos und Mitgliedschaften entstehen beim Ablegen von selbst. Du kannst sie auch von Hand erfassen."),
    Object.keys(ART).map((a) => { const g = aktiv.filter((v) => v.art === a).sort((x, y) => kostenJahr(y) - kostenJahr(x)); if (!g.length) return null;
      return h("section", {}, h("h2", { class: "mit-summe" }, ARTEN[a], h("span", {}, `CHF ${zahl(g.reduce((s, v) => s + kostenJahr(v), 0), 0)} pro Jahr`)), h("div", { class: "liste" }, g.map(zeile))); }),
    beendet.length > 0 && h("details", { open: alt }, h("summary", {}, `${mz(beendet.length, "beendeter Vertrag", "beendete Verträge")}`), h("div", { class: "liste" }, beendet.map(zeile))));
}

async function neu(app) {
  const n = h("input", { required: true, placeholder: "z. B. Hausratversicherung" }), an = h("input", {}); let art = "versicherung";
  await dialog("Vertrag erfassen", h("div", { class: "formular" }, feld("Art", wahl(Object.entries(ART), art, (x) => { art = x; })), feld("Name", n), feld("Anbieter", an)), [{ text: "Erfassen", art: "knopf knopf-haupt", tun: async () => {
    if (!n.value.trim()) return false;
    const v = await app.neu("vertraege", { art, name: n.value.trim(), anbieter: an.value.trim(), nummer: "", personen: [], immobilien: [], betrag: null, intervall: "jaehrlich", beginn: null, ende: null, kuendigungsfrist_monate: null, verlaengerung_monate: null });
    location.hash = `#/vertrag/${v.id}`;
  } }]);
}

export function vertrag(app, [id]) {
  const { S } = app;
  let v = S.vertraege.find((x) => x.id === id);
  if (!v) return leer("Diesen Vertrag gibt es nicht", "Er wurde gelöscht, oder du hast keinen Zugriff.", h("a", { class: "knopf", href: "#/vertraege" }, "Zu den Verträgen"));
  const aus = !app.darf(), info = h("div", {});
  const setze = async (w) => { const z = await app.sichern("vertraege", v.id, w); if (z) { v = z; infoZeichnen(); } };
  const text = (k, eig = {}) => h("input", { value: v[k] ?? "", disabled: aus, ...eig, onchange: (e) => setze({ [k]: e.target.value.trim() }) });
  const tag = (k) => h("input", { type: "date", value: v[k] ?? "", disabled: aus, onchange: (e) => setze({ [k]: e.target.value || null }) });
  const ganz = (k, max) => h("input", { inputmode: "numeric", value: v[k] ?? "", disabled: aus, onchange: (e) => { const n = e.target.value.trim() === "" ? null : Number(e.target.value); if (n !== null && !(Number.isInteger(n) && n >= 0 && n <= max)) return melden(`Bitte eine ganze Zahl zwischen 0 und ${max} eingeben.`); setze({ [k]: n }); } });
  const doks = app.aktive().filter((d) => d.vertrag_id === v.id).sort((a, b) => ((a.datum || "") < (b.datum || "") ? 1 : -1));

  function infoZeichnen() {
    const k = kuendigung(v);
    leeren(info, h("div", { class: "kennzeilen" }, h("div", {}, h("span", {}, "Kosten"), h("b", {}, v.betrag === null ? "nicht erfasst" : FAKTOR[v.intervall] ? `CHF ${zahl(kostenJahr(v), 0)} pro Jahr` : `${geld(v.betrag, v.waehrung)} einmalig`)),
      h("div", {}, h("span", {}, "Nächste Kündigung"), h("b", {}, v.status === "gekuendigt" ? "ist gekündigt" : v.status === "beendet" ? "Vertrag beendet" : k ? `bis ${datum(k.bis)}` : v.ende ? "Termin verpasst" : "kein Enddatum erfasst"), k && h("small", {}, `${relativ(k.bis)}, auf ${datum(k.ende)}`))));
  }
  infoZeichnen();
  // Entwicklung der Beträge aus den Rechnungen
  const verlauf = Object.values(Object.fromEntries(doks.filter((d) => d.betrag && d.datum && ["Rechnung", "Police"].includes(d.typ)).map((d) => [d.datum.slice(0, 4), d]).reverse())).sort((a, b) => (a.datum < b.datum ? -1 : 1));
  const max = Math.max(...verlauf.map((d) => Number(d.betrag)), 1);

  return h("div", { class: "vertrag-seite" }, h("div", { class: "akte-kopf" }, h("a", { class: "knopf-icon", href: "#/vertraege", "aria-label": "Zurück" }, icon("zurueck")), h("h1", {}, v.name),
    !aus && v.status === "aktiv" && ["versicherung", "abo", "mitgliedschaft", "vertrag"].includes(v.art) && h("button", { class: "knopf", onclick: () => kuendigungsbrief(app, v) }, "Kündigen")), info,
    h("div", { class: "zwei-spalten breit-links" },
      h("section", { class: "formular" },
        h("div", { class: "paar" }, feld("Name", text("name", { required: true })), feld("Art", wahl(Object.entries(ART), v.art, (x) => setze({ art: x }), { disabled: aus }))),
        h("div", { class: "paar" }, feld("Anbieter", text("anbieter")), feld("Nummer", text("nummer"))),
        S.personen.length > 0 && gruppe("Personen (mehrere möglich)", chips(S.personen, v.personen, (x) => setze({ personen: x }), aus)), S.immobilien.length > 0 && gruppe("Immobilien (mehrere möglich)", chips(S.immobilien, v.immobilien, (x) => setze({ immobilien: x }), aus)),
        h("div", { class: "paar" }, feld(`Betrag in ${v.waehrung}`, h("input", { inputmode: "decimal", value: v.betrag === null ? "" : zahl(Number(v.betrag)), disabled: aus, onchange: (e) => setze({ betrag: liesZahl(e.target.value) }) })), feld("Wie oft", wahl(Object.entries(INTERVALL), v.intervall, (x) => setze({ intervall: x }), { disabled: aus }))),
        h("div", { class: "paar" }, feld("Beginn", tag("beginn")), feld("Ende der Laufzeit", tag("ende"))),
        h("div", { class: "paar" }, feld("Kündigungsfrist in Monaten", ganz("kuendigungsfrist_monate", 60)), feld("Verlängert sich um Monate", ganz("verlaengerung_monate", 120), { hilfe: "Leer, wenn er einfach ausläuft" })),
        feld("Status", wahl([["aktiv", "Aktiv"], ["gekuendigt", "Gekündigt"], ["beendet", "Beendet"]], v.status, (x) => setze({ status: x }), { disabled: aus })),
        feld("Notiz", h("textarea", { rows: 2, disabled: aus, onchange: (e) => setze({ notiz: e.target.value.trim() }) }, v.notiz)),
        !aus && h("button", { class: "knopf-text rot", onclick: async () => { if (await fragen("Vertrag löschen?", "Die Dokumente bleiben erhalten, nur die Verknüpfung fällt weg.", "Löschen", true)) { try { await app.daten.loeschen("vertraege", v.id); S.dokumente.forEach((d) => { if (d.vertrag_id === v.id) d.vertrag_id = null; }); S.fristen = S.fristen.filter((f) => f.vertrag_id !== v.id); app.entfernen("vertraege", v.id); app.gehe("#/vertraege"); } catch (f) { melden(f.message); } } } }, "Vertrag löschen")),
      h("section", {}, verlauf.length > 1 && [h("h2", {}, "Kosten im Verlauf"), h("div", { class: "verlauf" }, verlauf.map((d) => h("div", {}, h("span", {}, d.datum.slice(0, 4)), h("i", { style: { width: `${(Number(d.betrag) / max) * 100}%` } }), h("b", {}, zahl(Number(d.betrag), 0)))))],
        h("h2", {}, "Dokumente"), doks.length ? h("div", { class: "liste" }, doks.map((d) => dokZeile(S, d))) : h("p", { class: "leise" }, "Noch kein Dokument mit diesem Vertrag verknüpft."))));
}

async function kuendigungsbrief(app, v) {
  const k = kuendigung(v), per = k ? datum(k.ende) : "den nächstmöglichen Termin";
  const wer = v.personen.map((i) => app.S.personen.find((p) => p.id === i)).filter(Boolean).map((p) => p.aliase[0] || p.name).join(", ");
  const t = h("textarea", { rows: 14 }, `Einschreiben\n\n${v.anbieter}\n\n\nKündigung ${v.name}${v.nummer ? `, Nummer ${v.nummer}` : ""}\n\nSehr geehrte Damen und Herren\n\nHiermit kündige ich den oben genannten Vertrag fristgerecht auf ${per}${k ? ", eventualiter auf den nächstmöglichen Termin" : ""}.\n\nBitte bestätigen Sie mir die Kündigung und das Vertragsende schriftlich.\n\nFreundliche Grüsse\n\n\n${wer || "[Name]"}`);
  const w = await dialog("Kündigungsschreiben", h("div", { class: "formular" }, k && h("p", {}, `Der Brief muss bis ${datum(k.bis)} beim Anbieter eintreffen. Prüfe die Frist im Vertrag.`), !k && h("p", {}, "Zu diesem Vertrag ist kein Kündigungstermin erfasst. Prüfe die Frist im Vertrag."), t),
    [{ text: "Kopieren", tun: async () => { await navigator.clipboard.writeText(t.value); melden("Kopiert"); return false; } }, { text: "Als gekündigt markieren", art: "knopf knopf-haupt", wert: true }]);
  if (w) { await app.sichern("vertraege", v.id, { status: "gekuendigt", ...(k ? { ende: k.ende } : {}) }); app.zeichnen(); }
}

// ---------------------------------------------------------------- Fristen
export function fristen(app) {
  const { S } = app, el = h("div", {});
  const zeichnen = () => {
    const offen = termine(S), hier = heute();
    const gruppen = [["Überfällig", offen.filter((t) => t.datum < hier)], ["Nächste 30 Tage", offen.filter((t) => t.datum >= hier && relTage(t) <= 30)], ["Bis in einem Jahr", offen.filter((t) => relTage(t) > 30 && relTage(t) <= 365)], ["Später", offen.filter((t) => relTage(t) > 365)]];
    const fertig = S.fristen.filter((f) => f.erledigt_am).sort((a, b) => (a.erledigt_am < b.erledigt_am ? 1 : -1)).slice(0, 30);
    const erledigen = async (f) => { const z = await app.sichern("fristen", f.id, { erledigt_am: new Date().toISOString() }); if (z) { zeichnen(); melden("Erledigt", { text: "Rückgängig", tun: async () => { await app.sichern("fristen", f.id, { erledigt_am: null }); zeichnen(); } }); } };
    leeren(el, kopf("Fristen", offen.length > 0 && h("button", { class: "knopf", onclick: () => kalender(offen.filter((t) => t.datum >= hier)) }, "In den Kalender"), app.darf() && app.alles() && h("button", { class: "knopf", onclick: async () => { if (await fristDialog(app)) zeichnen(); } }, icon("plus"), "Hinzufügen")),
      !offen.length && leer("Keine offenen Fristen", "Zahlungsfristen und Kündigungstermine aus deinen Dokumenten erscheinen hier."),
      gruppen.filter(([, l]) => l.length).map(([n, l]) => h("section", {}, h("h2", {}, n), h("ul", { class: "liste" }, l.map((t) => fristZeile(app, t, erledigen))))),
      fertig.length > 0 && h("details", {}, h("summary", {}, "Erledigt"), h("ul", { class: "liste" }, fertig.map((f) => fristZeile(app, f)))));
  };
  zeichnen(); el.auffrischen = zeichnen;
  return el;
}
const relTage = (t) => (new Date(t.datum) - new Date(heute())) / 864e5;

export function ics(liste) {
  const sauber = (s) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const falten = (z) => { // höchstens 75 Bytes pro Zeile
    const aus = []; let teil = "", n = 0;
    for (const c of z) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { aus.push(teil); teil = " "; n = 1; } teil += c; n += b; }
    return [...aus, teil].join("\r\n");
  };
  const stempel = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Dossier//DE", "CALSCALE:GREGORIAN", ...liste.flatMap((t) => {
    const d = t.datum.replace(/-/g, ""), m = new Date(t.datum + "T00:00:00Z"); m.setUTCDate(m.getUTCDate() + 1);
    const vor = t.art === "kuendigung" ? 14 : 2;
    return ["BEGIN:VEVENT", `UID:${t.id}@dossier`, `DTSTAMP:${stempel}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${m.toISOString().slice(0, 10).replace(/-/g, "")}`, `SUMMARY:${sauber(t.titel)}`, "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${sauber(t.titel)}`, `TRIGGER:-P${vor}DT15H`, "END:VALARM", "END:VEVENT"];
  }), "END:VCALENDAR"].map(falten).join("\r\n") + "\r\n";
}
const kalender = (l) => speichern(new Blob([ics(l)], { type: "text/calendar" }), "Dossier-Fristen.ics");
