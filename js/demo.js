// Demo mit frei erfundenen Personen, Firmen und Dokumenten. Alles bleibt im Speicher dieser Seite.
import { iso, plusMonate, heute, glatt, geld, datum } from "./hilf.js";
import { textebene } from "./pdf.js";

const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
const id = () => crypto.randomUUID();
const inTagen = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
const J = new Date().getFullYear();
const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));

export function demoDaten() {
  const P = { lea: id(), thomas: id(), ursula: id(), nico: id() }, I = { linden: id(), dorf: id(), see: id() };
  const ich = { id: id(), email: "lea@beispiel.ch" };
  const V = Object.fromEntries(["hausrat", "gebaeude", "kkLea", "kkThomas", "handy", "auto", "club", "zeitung", "hypothek", "rechtsschutz"].map((k) => [k, id()]));
  const alle = Object.values(P);
  const t = {
    haushalte: [{ id: id(), name: "Familie Brunner", sparmodus: false, ki_limit_usd: 20, kategorien: ["Versicherung", "Liegenschaft", "Steuern", "Bank & Vorsorge", "Gesundheit", "Arbeit & Lohn", "Ausbildung", "Fahrzeug", "Mitgliedschaft", "Abo & Telekom", "Behörden & Ausweise", "Kauf & Garantie", "Reisen", "Sonstiges"] }],
    mitglieder: [{ user_id: ich.id, name: "Lea", email: ich.email, rolle: "admin", alles_sehen: true, frei_personen: [], frei_immobilien: [] }, { user_id: id(), name: "Ursula", email: "ursula@beispiel.ch", rolle: "leser", alles_sehen: false, frei_personen: [P.ursula], frei_immobilien: [I.linden] }],
    personen: [
      { id: P.lea, name: "Lea", beziehung: "Ich", aliase: ["Lea Brunner", "L. Brunner"], farbe: "gruen", reihenfolge: 0 },
      { id: P.thomas, name: "Thomas", beziehung: "Vater", aliase: ["Thomas Brunner"], farbe: "blau", reihenfolge: 1 },
      { id: P.ursula, name: "Ursula", beziehung: "Mutter", aliase: ["Ursula Brunner-Meier"], farbe: "rot", reihenfolge: 2 },
      { id: P.nico, name: "Nico", beziehung: "Bruder", aliase: ["Nico Brunner"], farbe: "gelb", reihenfolge: 3 }],
    immobilien: [
      { id: I.linden, name: "Lindenweg 4", adresse: "Lindenweg 4, 4999 Musterwil", hinweise: "3 Wohnungen, vermietet", farbe: "grau", reihenfolge: 0 },
      { id: I.dorf, name: "Dorfstrasse 18", adresse: "Dorfstrasse 18, 4999 Musterwil", hinweise: "Eigenheim, Ölheizung", farbe: "grau", reihenfolge: 1 },
      { id: I.see, name: "Seehalde 7", adresse: "Seehalde 7, 6999 Seedorf", hinweise: "Ferienwohnung", farbe: "grau", reihenfolge: 2 }],
    spalten: [{ id: id(), schluessel: "zahlungsart", name: "Zahlungsart", typ: "auswahl", optionen: ["eBill", "LSV", "QR-Rechnung"], anweisung: "Wie wird bezahlt?", reihenfolge: 0 }],
    vertraege: [], dokumente: [], fristen: [], ansichten: [], ki_nutzung: [], importe: [],
  };
  const vertrag = (k, art, name, anbieter, nummer, personen, immobilien, betrag, intervall, ende, frist, verl) => t.vertraege.push({
    id: V[k], erstellt_von: ich.id, art, name, anbieter, nummer, personen, immobilien, betrag, waehrung: "CHF", intervall, beginn: ende ? plusMonate(ende, -36) : null, ende,
    kuendigungsfrist_monate: frist, verlaengerung_monate: verl, status: "aktiv", sichtbarkeit: "familie", notiz: "" });
  vertrag("hausrat", "versicherung", "Hausrat und Privathaftpflicht", "Nordwind", "HR 22.418.903", alle, [], 486, "jaehrlich", `${J + 1}-06-30`, 3, 12);
  vertrag("gebaeude", "versicherung", "Gebäudeversicherung", "Nordwind", "GB 77.120.556", [P.thomas, P.ursula], [I.linden, I.dorf], 1840, "jaehrlich", `${J + 2}-12-31`, 3, 12);
  vertrag("kkLea", "versicherung", "Krankenkasse", "Santéa", "801.55.219", [P.lea], [], 342.4, "monatlich", `${J}-12-31`, 1, 12);
  vertrag("kkThomas", "versicherung", "Krankenkasse", "Santéa", "801.55.014", [P.thomas], [], 468.9, "monatlich", `${J}-12-31`, 1, 12);
  vertrag("handy", "abo", "Handy-Abo Swiss XL", "Telnova", "K-338201", [P.lea], [], 49, "monatlich", plusMonate(heute(), 4), 2, 12);
  vertrag("auto", "versicherung", "Autoversicherung", "Bergland", "MF 5520-118", [P.thomas], [], 1120, "jaehrlich", plusMonate(heute(), 5), 3, 12);
  vertrag("club", "mitgliedschaft", "Pannenhilfe", "Auto-Club Helvetia", "2204 118", [P.thomas], [], 94, "jaehrlich", plusMonate(heute(), 7), 1, 12);
  vertrag("zeitung", "abo", "Tageszeitung", "Musterwiler Tagblatt", "A-77120", [P.ursula], [], 389, "jaehrlich", plusMonate(heute(), 3), 1, 12);
  vertrag("hypothek", "hypothek", "Festhypothek 1.85 %", "Kantonalbank Musterwil", "H 44.901.2", [P.thomas, P.ursula], [I.linden], 2590, "quartalsweise", `${J + 3}-03-31`, 6, null);
  vertrag("rechtsschutz", "versicherung", "Rechtsschutz", "Lexa", "RS 90-441", [P.thomas, P.ursula], [], 312, "jaehrlich", `${J + 1}-12-31`, 3, 12);

  const dok = (titel, absender, typ, kategorie, dat, betrag, nummer, personen, immobilien, mehr = {}) => {
    const d = { id: id(), erstellt_von: ich.id, titel, absender, typ, kategorie, datum: dat, betrag, waehrung: "CHF", nummer, zusammenfassung: "", volltext: "", tags: [], personen, immobilien,
      vertrag_id: null, vertrag_vorschlag: null, steuerjahr: null, bezahlt_am: null, blatt_von: null, blatt_bis: null, blatt_total: null, unvollstaendig: false, gehoert_zu: null, gehoert_davor: false, nicht_zu: [], extras: {}, original_ort: "Ordner 3", original_noetig: false, notiz: "", status: "abgelegt", unsicher: [], hinweis: "", sichtbarkeit: "familie",
      seiten: 1, bytes: 240000, herkunft: "Stapel 1.pdf", geloescht_am: null, erstellt_am: new Date(Date.now() - t.dokumente.length * 36e5).toISOString(), geaendert_am: new Date().toISOString(), ...mehr };
    d.datei_pfad = `${t.haushalte[0].id}/${d.id}.pdf`;
    t.dokumente.push(d);
    return d;
  };
  const VE = "Versicherung", LI = "Liegenschaft", ST = "Steuern", RE = "Rechnung";
  dok("Police Hausrat und Privathaftpflicht", "Nordwind", "Police", VE, `${J - 2}-06-14`, 486, "HR 22.418.903", alle, [], { vertrag_id: V.hausrat, original_noetig: true, zusammenfassung: "Versicherungssumme Hausrat CHF 120’000, Privathaftpflicht CHF 5 Mio. Selbstbehalt CHF 200. Laufzeit drei Jahre.", tags: ["Diebstahl", "Glasbruch", "Haftpflicht"] });
  dok(`Prämienrechnung Hausrat ${J}`, "Nordwind", RE, VE, `${J}-06-02`, 486, "HR 22.418.903", alle, [], { vertrag_id: V.hausrat, extras: { zahlungsart: "eBill" } });
  dok(`Prämienrechnung Hausrat ${J - 1}`, "Nordwind", RE, VE, `${J - 1}-06-03`, 462, "HR 22.418.903", alle, [], { vertrag_id: V.hausrat });
  dok("Police Gebäudeversicherung", "Nordwind", "Police", VE, `${J - 1}-01-08`, 1840, "GB 77.120.556", [P.thomas, P.ursula], [I.linden, I.dorf], { vertrag_id: V.gebaeude, original_noetig: true, zusammenfassung: "Deckt Wasser, Glas und Haftpflicht für beide Liegenschaften. Feuer und Elementarschäden laufen über den Kanton." });
  dok("Heizöl 3’000 Liter", "Keller Brennstoffe", RE, LI, `${J}-09-18`, 3186.5, "R-20418", [], [I.dorf], { steuerjahr: J, zusammenfassung: "Lieferung vom 16. September in den Tank der Dorfstrasse 18, CHF 106.20 pro 100 Liter.", tags: ["Heizung", "Nebenkosten"], extras: { zahlungsart: "QR-Rechnung" } });
  dok("Heizöl 2’800 Liter", "Keller Brennstoffe", RE, LI, `${J - 1}-10-02`, 2912, "R-18822", [], [I.dorf], { steuerjahr: J - 1, bezahlt_am: `${J - 1}-10-28`, tags: ["Heizung", "Nebenkosten"] });
  dok("Tankrevision", "Tanktech Musterwil", RE, LI, `${J}-05-11`, 890, "TT-5512", [], [I.dorf], { steuerjahr: J, bezahlt_am: `${J}-06-08`, zusammenfassung: "Tank gereinigt und geprüft, keine Mängel. Nächste Kontrolle in zehn Jahren." });
  dok("Mietvertrag Wohnung 1. OG", "Lindenweg 4", "Vertrag", LI, `${J - 3}-04-01`, 1650, "", [P.thomas, P.ursula], [I.linden], { original_noetig: true, seiten: 4, zusammenfassung: "Unbefristeter Mietvertrag, CHF 1’650 pro Monat inklusive Nebenkosten. Kündbar mit drei Monaten Frist auf Ende März und September." });
  dok(`Nebenkostenabrechnung ${J - 1}`, "Lindenweg 4", "Kontoauszug", LI, `${J}-03-20`, 2140, "", [P.thomas], [I.linden], { steuerjahr: J - 1 });
  dok(`Zinsausweis Hypothek ${J - 1}`, "Kantonalbank Musterwil", "Steuerbeleg", ST, `${J}-01-12`, 10360, "H 44.901.2", [P.thomas, P.ursula], [I.linden], { vertrag_id: V.hypothek, steuerjahr: J - 1 });
  dok("Offerte Dachsanierung", "Holzbau Frei", "Offerte", LI, `${J}-08-27`, 48200, "O-311", [P.thomas], [I.see], { seiten: 3 });
  dok(`Kurtaxe ${J}`, "Gemeinde Seedorf", RE, LI, `${J}-07-04`, 180, "KT-0088", [P.ursula], [I.see]);
  dok(`Lohnausweis ${J - 1}`, "Hallwag Technik", "Lohnausweis", "Arbeit & Lohn", `${J}-01-24`, null, "", [P.lea], [], { steuerjahr: J - 1 });
  dok(`Lohnausweis ${J - 1}`, "Gemeinde Musterwil", "Lohnausweis", "Arbeit & Lohn", `${J}-01-19`, null, "", [P.ursula], [], { steuerjahr: J - 1 });
  dok(`Bescheinigung Säule 3a ${J - 1}`, "Kantonalbank Musterwil", "Steuerbeleg", "Bank & Vorsorge", `${J}-01-10`, 7056, "3A-6621", [P.lea], [], { steuerjahr: J - 1 });
  dok("Definitive Steuerveranlagung", "Steueramt Musterwil", "Bescheid", ST, `${J}-10-30`, 6420.35, "NP 118.204", [P.lea], [], { steuerjahr: J - 1, zusammenfassung: `Steuerbares Einkommen gemäss Deklaration. Einsprache innert 30 Tagen möglich.` });
  dok("Prämienübersicht Krankenkasse", "Santéa", "Police", VE, `${J}-10-15`, 342.4, "801.55.219", [P.lea], [], { vertrag_id: V.kkLea, zusammenfassung: "Franchise CHF 2’500, Modell Hausarzt. Die neue Prämie gilt ab Januar." });
  dok("Prämienübersicht Krankenkasse", "Santéa", "Police", VE, `${J}-10-15`, 468.9, "801.55.014", [P.thomas], [], { vertrag_id: V.kkThomas });
  dok("Rechnung Zahnbehandlung", "Praxis am Bach", RE, "Gesundheit", `${J}-04-08`, 612, "4471", [P.nico], [], { steuerjahr: J, bezahlt_am: `${J}-04-30`, sichtbarkeit: "privat" });
  dok("Handy-Abo Bestätigung", "Telnova", "Bestätigung", "Abo & Telekom", `${J}-02-02`, 49, "K-338201", [P.lea], [], { vertrag_id: V.handy });
  dok("Fahrzeugausweis", "Strassenverkehrsamt", "Ausweis", "Fahrzeug", `${J - 4}-11-03`, null, "ZZ 104 882", [P.thomas], [], { original_noetig: true, original_ort: "Handschuhfach" });
  dok("Jahresbeitrag Pannenhilfe", "Auto-Club Helvetia", RE, "Mitgliedschaft", `${J}-07-15`, 94, "2204 118", [P.thomas], [], { vertrag_id: V.club });
  dok("Abo-Rechnung Tageszeitung", "Musterwiler Tagblatt", RE, "Abo & Telekom", `${J}-03-28`, 389, "A-77120", [P.ursula], [], { vertrag_id: V.zeitung });
  dok("Garantieschein Waschmaschine", "Elektro Sutter", "Garantieschein", "Kauf & Garantie", `${J}-02-20`, 1290, "SN 8841207", [P.ursula], [I.dorf], { zusammenfassung: `Zwei Jahre Garantie bis 20. Februar ${J + 2}. Kaufbeleg liegt bei.`, tags: ["Haushaltgerät", "Reparatur"] });
  dok("Diplom Kauffrau EFZ", "Kanton Musterland", "Zeugnis", "Ausbildung", `${J - 8}-07-05`, null, "", [P.lea], [], { original_noetig: true, original_ort: "Tresor" });
  dok("Lehrvertrag", "Schreinerei Wyss", "Vertrag", "Ausbildung", `${J - 1}-08-01`, null, "", [P.nico], [], { original_noetig: true });

  const frist = (titel, d, art, mehr = {}) => t.fristen.push({ id: id(), titel, datum: d, art, dokument_id: null, vertrag_id: null, erledigt_am: null, ...mehr });
  const f0 = (teil) => t.dokumente.find((x) => x.titel.includes(teil))?.id;
  frist("Offerte Dachsanierung annehmen oder absagen", inTagen(9), "termin", { dokument_id: f0("Dachsanierung") });
  frist(`Garantie Waschmaschine endet`, `${J + 2}-02-20`, "ablauf", { dokument_id: f0("Waschmaschine") });
  frist("Schlussrechnung Steuern bezahlen", inTagen(-3), "zahlung", { dokument_id: f0("Steuerveranlagung") });

  const dateien = new Map();

  // ------------------------------------------------------------ PDF-Seiten für die Demo
  const latin = (s) => String(s).replace(/’/g, "'").replace(/[−–—]/g, "-").replace(/[^\x00-\xff]/g, "");
  async function brief(pdf, { absender, titel, nummer, dat, zeilen, betrag, von = 1, bis = 1 }) {
    const s = pdf.addPage([595, 842]), n = await pdf.embedFont(StandardFonts.Helvetica), b = await pdf.embedFont(StandardFonts.HelveticaBold);
    const w = (txt, x, y, g = 11, f = n, c = rgb(0.13, 0.17, 0.2)) => s.drawText(latin(txt), { x, y, size: g, font: f, color: c });
    w(absender, 60, 770, 17, b, rgb(0.12, 0.37, 0.29));
    w("Beispieldokument, frei erfunden", 60, 752, 8, n, rgb(0.5, 0.55, 0.6));
    if (von === 1) { w("Familie Brunner", 340, 700); w("Dorfstrasse 18", 340, 685); w("4999 Musterwil", 340, 670); w(`Musterwil, ${datum(dat)}`, 60, 610); }
    w(titel, 60, 575, 14, b);
    if (nummer) w(`Referenz ${nummer}`, 60, 555, 10);
    zeilen.forEach((z, i) => w(z, 60, 515 - i * 18));
    if (betrag) { w("Total", 60, 480 - zeilen.length * 18, 12, b); w(geld(betrag), 440, 480 - zeilen.length * 18, 12, b); }
    w(`Seite ${von} von ${bis}`, 60, 50, 9);
  }
  const STAPEL = [
    { nr: "HR 22.418.903", seiten: 2, absender: "Nordwind", titel: `Prämienrechnung Hausrat ${J + 1}`, dat: inTagen(-6), betrag: 512, zeilen: ["Guten Tag", "", "Wir bedanken uns für Ihr Vertrauen und stellen Ihnen die Jahresprämie", "für Hausrat und Privathaftpflicht in Rechnung.", "", `Zahlbar bis ${datum(inTagen(24))}`],
      ergebnis: () => ({ typ: RE, kategorie: VE, personen: alle, vertrag_id: V.hausrat, zusammenfassung: "Jahresprämie für die ganze Familie. CHF 26 mehr als im letzten Jahr.", tags: ["Haftpflicht"], extras: { zahlungsart: "QR-Rechnung" }, fristen: [["Prämie Hausrat bezahlen", inTagen(24), "zahlung"]] }) },
    { leer: true },
    { nr: "K-902277", seiten: 3, absender: "Telnova", titel: "Vertragsbestätigung Glasfaser", dat: inTagen(-11), betrag: 69, zeilen: ["Internet Glasfaser 1 Gbit/s, CHF 69 pro Monat", "Vertragsdauer 24 Monate, danach Verlängerung um 12 Monate", "Kündigungsfrist 2 Monate", "Anschlussort: Seehalde 7, 6999 Seedorf"],
      ergebnis: () => ({ typ: "Vertrag", kategorie: "Abo & Telekom", personen: [P.ursula], immobilien: [I.see], zusammenfassung: "Internetanschluss für die Ferienwohnung, CHF 69 pro Monat, 24 Monate fest.", tags: ["Internet", "Router"], unsicher: ["personen"],
        vertrag_vorschlag: { art: "abo", name: "Internet Glasfaser", anbieter: "Telnova", nummer: "K-902277", betrag: 69, waehrung: "CHF", intervall: "monatlich", beginn: inTagen(-11), ende: plusMonate(inTagen(-11), 24), kuendigungsfrist_monate: 2, verlaengerung_monate: 12 } }) },
    { nr: "NP 118.204", seiten: 1, absender: "Steueramt Musterwil", titel: `Provisorische Steuerrechnung ${J}`, dat: inTagen(-20), betrag: 6600, zeilen: [`Provisorische Rechnung für das Steuerjahr ${J}`, "Steuerpflichtige Person: Lea Brunner", "", `Zahlbar bis ${datum(inTagen(66))}`],
      ergebnis: () => ({ typ: RE, kategorie: ST, personen: [P.lea], steuerjahr: J, zusammenfassung: "Vorläufiger Betrag, die Schlussrechnung folgt nach der Veranlagung.", tags: ["Akonto"], fristen: [[`Provisorische Steuern ${J} bezahlen`, inTagen(66), "zahlung"]] }) },
    { nr: "R-21090", seiten: 1, absender: "Keller Brennstoffe", titel: "Heizöl 1'500 Liter", dat: inTagen(-14), betrag: 1641, zeilen: ["Lieferadresse: Dorfstrasse 18, 4999 Musterwil", "1'500 Liter Heizöl zu CHF 109.40 pro 100 Liter", "", `Zahlbar bis ${datum(inTagen(16))}`],
      ergebnis: () => ({ typ: RE, kategorie: LI, immobilien: [I.dorf], steuerjahr: J, zusammenfassung: "Nachbestellung für den Winter, CHF 109.40 pro 100 Liter.", tags: ["Heizung", "Nebenkosten"], extras: { zahlungsart: "QR-Rechnung" }, fristen: [["Heizöl bezahlen", inTagen(16), "zahlung"]] }) },
    { nr: "M-0412", seiten: 1, absender: "Turnverein Musterwil", titel: "Mitgliederbeitrag", dat: inTagen(-30), betrag: 120, zeilen: ["Jahresbeitrag Aktivmitglied", "Nico Brunner"],
      ergebnis: () => ({ typ: RE, kategorie: "Mitgliedschaft", personen: [P.nico], zusammenfassung: "Jahresbeitrag als Aktivmitglied.", tags: ["Sport", "Verein"],
        vertrag_vorschlag: { art: "mitgliedschaft", name: "Turnverein", anbieter: "Turnverein Musterwil", nummer: "M-0412", betrag: 120, waehrung: "CHF", intervall: "jaehrlich", beginn: null, ende: null, kuendigungsfrist_monate: null, verlaengerung_monate: null } }) },
  ];

  const kopie = (x) => (x === undefined ? undefined : structuredClone(x));
  const tab = { haushalte: "haushalte" };
  const T = (n) => t[tab[n] ?? n];

  return {
    demo: true,
    async sitzung() { return ich; },
    async abmelden() {}, async passwort() {}, async einrichten() {},
    async sitzungPruefen() { return "gut"; }, async downloadMerken() {},
    async kontenSicherheit() { return t.mitglieder.map((m) => ({ user_id: m.user_id, zwei_faktor: m.rolle === "admin", startpasswort: m.rolle !== "admin" })); },
    async protokoll() {
      const vor = (std) => new Date(Date.now() - std * 36e5).toISOString();
      return [["Lea", "download", "24 Dokumente als ZIP", 3], ["Lea", "freigabe", "Ursula sieht Ursula, Lindenweg", 28], ["Lea", "konto_angelegt", "Ursula", 28.1], ["Lea", "papierkorb", "Dokument «Werbung Küchenbau»", 75]]
        .map(([konto, aktion, ziel, std], i) => ({ id: 9 - i, konto, aktion, ziel, zeit: vor(std) }));
    },
    async faktoren() { return []; }, async faktorNeu() { throw new Error("In der Demo gibt es keine Anmeldung."); },
    async laden() {
      return kopie({ haushalt: t.haushalte[0], mitglieder: t.mitglieder, personen: t.personen, immobilien: t.immobilien, spalten: t.spalten, vertraege: t.vertraege, dokumente: t.dokumente, fristen: t.fristen, ansichten: t.ansichten, nutzung: [{ kosten_usd: 1.84, aktion: "auslesen" }] });
    },
    async einfuegen(n, z) {
      const vorgabe = n === "dokumente" ? { titel: "Neues Dokument", absender: "", typ: "", kategorie: "", datum: null, betrag: null, waehrung: "CHF", nummer: "", zusammenfassung: "", volltext: "", tags: [], personen: [], immobilien: [], vertrag_id: null, vertrag_vorschlag: null, steuerjahr: null, bezahlt_am: null, blatt_von: null, blatt_bis: null, blatt_total: null, unvollstaendig: false, gehoert_zu: null, gehoert_davor: false, nicht_zu: [], extras: {}, original_ort: "", original_noetig: false, notiz: "", unsicher: [], hinweis: "", sichtbarkeit: "familie", geloescht_am: null }
        : n === "vertraege" ? { notiz: "", status: "aktiv", sichtbarkeit: "familie", waehrung: "CHF" } : n === "fristen" ? { erledigt_am: null, dokument_id: null, vertrag_id: null } : n === "importe" ? { fertig: false, naechste_seite: 1 } : {};
      const neu = { id: id(), erstellt_von: ich.id, erstellt_am: new Date().toISOString(), ...vorgabe, ...kopie(z) };
      if (n === "dokumente") neu.datei_pfad = `${t.haushalte[0].id}/${neu.id}.pdf`;
      T(n).push(neu);
      return kopie(neu);
    },
    async aendern(n, i, w, schl = "id") { const z = T(n).find((x) => x[schl] === i); Object.assign(z, kopie(w)); return kopie(z); },
    async loeschen(n, i) {
      t[n] = T(n).filter((x) => x.id !== i);
      if (n === "personen" || n === "immobilien") for (const z of [...t.dokumente, ...t.vertraege]) z[n] = z[n].filter((x) => x !== i);
      if (n === "vertraege") { t.dokumente.forEach((d) => { if (d.vertrag_id === i) d.vertrag_id = null; }); t.fristen = t.fristen.filter((f) => f.vertrag_id !== i); }
      if (n === "dokumente") t.fristen = t.fristen.filter((f) => f.dokument_id !== i);
    },
    async holen(n, i) { return kopie(T(n).find((x) => x.id === i)); },
    async fristenZu(i) { return kopie(t.fristen.filter((f) => f.dokument_id === i)); },
    async importFinden(sha) { return kopie(t.importe.find((x) => x.sha256 === sha) ?? null); },
    async volltext(i) { return t.dokumente.find((x) => x.id === i).volltext; },
    async suchen(suche) {
      const woerter = glatt(suche).split(/[^a-z0-9]+/).filter((w) => w && !["der", "die", "das", "von", "fur", "und", "in", "im", "mit"].includes(w));
      const name = new Map([...t.personen, ...t.immobilien].map((z) => [z.id, z.name]));
      if (!woerter.length) return [];
      return t.dokumente.filter((d) => !d.geloescht_am).map((d) => {
        const kopf = glatt([d.titel, d.absender, d.nummer, d.tags.join(" ")].join(" ")), rest = glatt([d.typ, d.kategorie, d.zusammenfassung, d.volltext, d.original_ort, ...[...d.personen, ...d.immobilien].map((x) => name.get(x))].join(" "));
        const punkte = woerter.map((w) => (kopf.includes(w) ? 3 : rest.includes(w) ? 1 : 0));
        return { id: d.id, rang: punkte.every(Boolean) ? punkte.reduce((a, b) => a + b) : 0, ausschnitt: "" };
      }).filter((x) => x.rang).sort((a, b) => b.rang - a.rang);
    },
    async dateiLaden(pfad) {
      if (!dateien.has(pfad)) {
        const d = t.dokumente.find((x) => x.datei_pfad === pfad), pdf = await PDFDocument.create();
        for (let s = 1; s <= d.seiten; s++) await brief(pdf, { absender: d.absender, titel: d.titel, nummer: d.nummer, dat: d.datum || heute(), zeilen: s === 1 ? (d.zusammenfassung || "Dieses Dokument gehört zu den Beispieldaten.").match(/.{1,78}(\s|$)/g) : ["Weitere Bestimmungen"], betrag: s === d.seiten ? d.betrag : null, von: s, bis: d.seiten });
        dateien.set(pfad, await pdf.save());
      }
      return dateien.get(pfad).slice().buffer;
    },
    async dateiSpeichern(pfad, bytes) { dateien.set(pfad, new Uint8Array(bytes)); },
    async dateienLoeschen(pfade) { pfade.forEach((p) => dateien.delete(p)); },

    async beispielStapel() {
      const pdf = await PDFDocument.create();
      for (const s of STAPEL) {
        if (s.leer) { pdf.addPage([595, 842]); continue; }
        for (let n = 1; n <= s.seiten; n++) await brief(pdf, { ...s, nummer: s.nr, zeilen: n === 1 ? s.zeilen : n === s.seiten && s.nr[0] === "H" ? ["Empfangsschein und Zahlteil"] : ["Allgemeine Bedingungen"], betrag: n === 1 ? s.betrag : null, von: n, bis: s.seiten });
      }
      return new File([await pdf.save()], "Beispiel-Stapel.pdf", { type: "application/pdf" });
    },

    async ki(aktion, e) {
      if (aktion === "status") return { ki: true, genau: "Demo", guenstig: "Demo" };
      if (aktion === "grenzen") {
        await warte(1400);
        const texte = await textebene(dateien.get(e.pfad)), leer = [], dokumente = [];
        texte.forEach((x, i) => {
          if (x.length < 5) return leer.push(i + 1);
          if (!dokumente.length || !/Seite ([2-9]|\d\d) von/.test(x)) dokumente.push({ beginn: i + 1, seiten: [], stichwort: "", fortsetzung: false, sicher: true });
          dokumente.at(-1).seiten.push(i + 1);
        });
        return { dokumente, leer };
      }
      if (aktion === "analyse") {
        await warte(700 + Math.random() * 1500);
        const d = t.dokumente.find((x) => x.id === e.dokument_id);
        const txt = (await textebene(dateien.get(d.datei_pfad)).catch(() => [])).join(" ");
        const m = STAPEL.find((s) => s.nr && txt.includes(latin(s.nr)) && txt.includes(latin(s.titel)));
        if (m) {
          const { fristen = [], ...r } = m.ergebnis();
          Object.assign(d, { titel: m.titel.replace("'", "’"), absender: m.absender, datum: m.dat, betrag: m.betrag, nummer: m.nr, status: "pruefen" }, kopie(r));
          t.fristen = t.fristen.filter((f) => f.dokument_id !== d.id);
          fristen.forEach(([titel, dd, art]) => frist(titel, dd, art, { dokument_id: d.id }));
        } else {
          Object.assign(d, { titel: (d.herkunft || "Dokument").replace(/\.\w+$/, ""), datum: heute(), status: "pruefen", kategorie: "Sonstiges", typ: "Sonstiges", unsicher: ["titel", "absender", "datum", "personen"], hinweis: "In der Demo liest keine KI mit. Mit deiner eigenen Installation werden diese Felder ausgefüllt." });
        }
        return { ok: true };
      }
      if (aktion === "frage") {
        await warte(1300);
        const fw = glatt(e.frage).split(/[^a-z0-9]+/).filter((w) => w.length > 3);
        const treffer = t.dokumente.filter((d) => !d.geloescht_am).map((d) => [fw.filter((w) => glatt([d.titel, d.absender, d.kategorie, d.zusammenfassung, d.tags.join(" ")].join(" ")).includes(w)).length, d]).filter(([n]) => n).sort((a, b) => b[0] - a[0] || (b[1].datum > a[1].datum ? 1 : -1)).slice(0, 3).map(([, d]) => d);
        if (!treffer.length) return { antwort: "Dazu finde ich in den Beispieldaten nichts. Frage zum Beispiel nach Heizöl, Hausrat oder Waschmaschine.", quellen: [] };
        const d = treffer[0];
        return { antwort: `${d.absender}, «${d.titel}» vom ${datum(d.datum)}${d.betrag ? `: ${geld(d.betrag)}` : ""}. ${d.zusammenfassung} Diese Antwort ist in der Demo zusammengesetzt. In deiner Installation liest Claude die Dokumente und formuliert sie selbst.`, quellen: treffer.map((x) => x.id) };
      }
      if (aktion === "konto_anlegen") { t.mitglieder.push({ user_id: id(), name: e.name, email: e.email, rolle: e.rolle, alles_sehen: false, frei_personen: [], frei_immobilien: [] }); return { passwort: "demo-demo-demo-demo" }; }
      if (aktion === "konto_entfernen") { t.mitglieder = t.mitglieder.filter((m) => m.user_id !== e.user_id); return { ok: true }; }
      if (aktion === "passwort_neu") return { passwort: "demo-demo-demo-demo" };
      return { ok: true };
    },
  };
}
