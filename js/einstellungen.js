import { h, icon, leeren, mz, mb, melden, fehlerText, dialog, fragen, zahl, glatt } from "./hilf.js";
import { kopf, codeFeld, feld, gruppe, wahl, chips, leer, siehtAlles, darfSehen, FARBEN, farbeVon } from "./app.js";
import { alsZip, ordnerMoeglich, ordnerSichern, gemerkterOrdner } from "./export.js";

const TEILE = [["familie", "Personen"], ["immobilien", "Immobilien"], ["spalten", "Eigene Spalten"], ["kategorien", "Kategorien"], ["sicherung", "Sicherung"], ["konten", "Konten"], ["protokoll", "Protokoll"], ["ki", "KI und Kosten"], ["konto", "Mein Konto"]];
const ROLLE = { admin: "Admin, darf alles", bearbeiter: "Bearbeiten und hinzufügen", leser: "Nur ansehen" };
const TYP = { text: "Text", zahl: "Zahl", datum: "Datum", janein: "Ja oder Nein", auswahl: "Auswahl" };

export function einstellungen(app, [teil = "familie"]) {
  const inhalt = { familie, immobilien, spalten, kategorien, sicherung, konten, protokoll, ki, konto }[teil] ?? familie;
  const reiter = h("nav", { class: "reiter", "aria-label": "Einstellungen" }, TEILE.filter(([k]) => k !== "protokoll" || app.admin()).map(([k, n]) => h("a", { href: `#/einstellungen/${k}`, "aria-current": k === teil ? "page" : null }, n)));
  requestAnimationFrame(() => { const a = reiter.querySelector("[aria-current]"); if (a) reiter.scrollLeft = a.offsetLeft - reiter.offsetLeft - 60; });
  return h("div", { class: "einstellungen" }, kopf("Einstellungen"), reiter, h("section", {}, inhalt(app)));
}

const farbwahl = (wert, aendern) => { const el = h("div", { class: "farben" }, FARBEN.map((f) => h("button", { type: "button", "aria-label": f, "aria-pressed": String(f === wert), style: { background: `var(--o-${f})` }, onclick: (e) => { el.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); aendern(f); } }))); return el; };

function listeVon(app, tabelle, { zeile, bearbeiten, neu, text }) {
  const aus = !app.darf() || !app.alles();
  return [h("p", { class: "leise" }, text),
    h("div", { class: "liste" }, app.S[tabelle].map((z) => h("button", { class: "eintrag", disabled: aus, onclick: () => bearbeiten(z) }, zeile(z), !aus && icon("weiter")))),
    !aus && h("button", { class: "knopf", onclick: () => bearbeiten(null) }, icon("plus"), neu)];
}
async function formular(app, tabelle, titel, z, felder, werte, loeschText) {
  const knoepfe = [{ text: "Speichern", art: "knopf knopf-haupt", tun: async () => {
    const w = werte(); if (typeof w === "string") { melden(w); return false; }
    if (z) app.uebernehmen(tabelle, await app.daten.aendern(tabelle, z.id, w)); else await app.neu(tabelle, { ...w, reihenfolge: app.S[tabelle].length });
    app.zeichnen();
  } }];
  if (z) knoepfe.unshift({ text: "Löschen", art: "knopf rot", tun: async () => {
    const allein = tabelle === "spalten" ? [] : app.S.dokumente.filter((x) => !x.geloescht_am && x[tabelle].includes(z.id) && x.personen.length + x.immobilien.length === 1);
    const folge = allein.length ? ` ${allein.length === 1 ? "Ein Dokument gehört" : `${allein.length} Dokumente gehören`} sonst niemandem und ${allein.length === 1 ? "kommt" : "kommen"} zurück zu «Zu prüfen», damit du sie neu zuordnest.` : "";
    if (!(await fragen(`«${z.name}» löschen?`, `${loeschText}${folge}`, "Löschen", true))) return false;
    await app.daten.loeschen(tabelle, z.id);
    if (tabelle !== "spalten") for (const x of [...app.S.dokumente, ...app.S.vertraege]) { x[tabelle] = x[tabelle].filter((i) => i !== z.id); }
    for (const x of allein) if (x.status === "abgelegt") x.status = "pruefen";
    app.entfernen(tabelle, z.id); app.zeichnen();
  } });
  await dialog(titel, h("div", { class: "formular" }, felder), knoepfe);
}

function familie(app) {
  const bearbeiten = (z) => {
    const n = h("input", { value: z?.name ?? "" }), b = h("input", { value: z?.beziehung ?? "", placeholder: "z. B. Mutter" }), a = h("textarea", { rows: 3 }, (z?.aliase ?? []).join("\n"));
    let farbe = z?.farbe ?? FARBEN[app.S.personen.length % 7];
    return formular(app, "personen", z ? z.name : "Person hinzufügen", z, [feld("Name", n), feld("Beziehung", b), feld("So steht der Name auf Dokumenten", a, { hilfe: "Eine Schreibweise pro Zeile, auch frühere Namen. Das hilft beim Zuordnen." }), gruppe("Farbe", farbwahl(farbe, (f) => { farbe = f; }))],
      () => (n.value.trim() ? { name: n.value.trim(), beziehung: b.value.trim(), aliase: a.value.split("\n").map((x) => x.trim()).filter(Boolean), farbe } : "Der Name fehlt."), "Die Dokumente bleiben erhalten, nur die Zuordnung fällt weg.");
  };
  return listeVon(app, "personen", { bearbeiten, neu: "Person hinzufügen", text: "Wem gehören die Dokumente? Ein Dokument kann mehreren Personen gehören.", zeile: (z) => [h("i", { class: "punkt", style: { background: farbeVon(z) } }), h("span", {}, h("b", {}, z.name), h("small", {}, [z.beziehung, z.aliase.join(", ")].filter(Boolean).join(": ")))] });
}
function immobilien(app) {
  const bearbeiten = (z) => {
    const n = h("input", { value: z?.name ?? "" }), a = h("input", { value: z?.adresse ?? "" }), hi = h("textarea", { rows: 3 }, z?.hinweise ?? ""); let farbe = z?.farbe ?? "grau";
    return formular(app, "immobilien", z ? z.name : "Immobilie hinzufügen", z, [feld("Kurzname", n), feld("Adresse", a), feld("Hinweise für die KI", hi, { hilfe: "Zum Beispiel Parzellennummer, Verwaltung oder Namen der Mieter" }), gruppe("Farbe", farbwahl(farbe, (f) => { farbe = f; }))],
      () => (n.value.trim() ? { name: n.value.trim(), adresse: a.value.trim(), hinweise: hi.value.trim(), farbe } : "Der Name fehlt."), "Die Dokumente bleiben erhalten, nur die Zuordnung fällt weg.");
  };
  return listeVon(app, "immobilien", { bearbeiten, neu: "Immobilie hinzufügen", text: "Dokumente zu Heizöl, Miete, Hypothek oder Unterhalt werden der richtigen Liegenschaft zugeordnet.", zeile: (z) => [h("i", { class: "punkt eckig", style: { background: farbeVon(z) } }), h("span", {}, h("b", {}, z.name), h("small", {}, [z.adresse, z.hinweise].filter(Boolean).join(", ")))] });
}
function spalten(app) {
  const bearbeiten = (z) => {
    const n = h("input", { value: z?.name ?? "", placeholder: "z. B. Selbstbehalt" }), a = h("textarea", { rows: 3, placeholder: "z. B. Wie hoch ist der Selbstbehalt pro Schadenfall?" }, z?.anweisung ?? ""), o = h("textarea", { rows: 3 }, (z?.optionen ?? []).join("\n"));
    const of = feld("Auswahlmöglichkeiten", o, { hilfe: "Eine pro Zeile" }); let typ = z?.typ ?? "text"; of.hidden = typ !== "auswahl";
    return formular(app, "spalten", z ? z.name : "Spalte anlegen", z, [feld("Name", n), feld("Was soll die KI eintragen?", a), z ? h("p", { class: "leise" }, `Typ: ${TYP[typ]}`) : feld("Typ", wahl(Object.entries(TYP), typ, (x) => { typ = x; of.hidden = x !== "auswahl"; })), of],
      () => {
        if (!n.value.trim()) return "Der Name fehlt.";
        const optionen = typ === "auswahl" ? o.value.split("\n").map((x) => x.trim()).filter(Boolean) : [];
        if (typ === "auswahl" && optionen.length < 2) return "Eine Auswahl braucht mindestens zwei Möglichkeiten.";
        if (z) return { name: n.value.trim(), anweisung: a.value.trim(), optionen };
        const basis = (glatt(n.value).replace(/[^a-z0-9]+/g, "_").replace(/^[_0-9]+|_+$/g, "") || "spalte").slice(0, 34); let s = basis;
        for (let i = 2; app.S.spalten.some((x) => x.schluessel === s); i++) s = `${basis}_${i}`;
        return { schluessel: s, name: n.value.trim(), typ, anweisung: a.value.trim(), optionen };
      }, "Die Werte verschwinden aus allen Dokumenten.");
  };
  return listeVon(app, "spalten", { bearbeiten, neu: "Spalte anlegen", text: "Wie in einer SharePoint-Liste: Du gibst Name und Frage vor, die KI füllt die Spalte bei jedem neuen Dokument aus. Bei bestehenden Dokumenten hilft «Neu auslesen».", zeile: (z) => h("span", {}, h("b", {}, z.name), h("small", {}, `${TYP[z.typ]}${z.anweisung ? `: ${z.anweisung}` : ""}`)) });
}
function kategorien(app) {
  const t = h("textarea", { rows: 16, disabled: !app.admin() }, app.S.haushalt.kategorien.join("\n"));
  return [h("p", { class: "leise" }, "Eine Kategorie pro Zeile, in der gewünschten Reihenfolge. Beim Umbenennen behalten bestehende Dokumente den alten Namen."), feld("Kategorien", t),
    app.admin() && h("button", { class: "knopf knopf-haupt", onclick: async () => { const k = [...new Set(t.value.split("\n").map((x) => x.trim()).filter(Boolean))]; if (!k.length) return melden("Mindestens eine Kategorie muss bleiben."); await haushalt(app, { kategorien: k }); } }, "Speichern")];
}
async function haushalt(app, w) { try { app.S.haushalt = await app.daten.aendern("haushalte", app.S.haushalt.id, w); melden("Gespeichert"); app.geaendert(); return true; } catch (f) { melden(f.message); return false; } }

function sicherung(app) {
  const d = app.aktive(), groesse = app.S.dokumente.reduce((s, x) => s + Number(x.bytes), 0), ordner = h("div", {});
  const zeichnen = async () => {
    if (!ordnerMoeglich()) return leeren(ordner, h("p", { class: "leise" }, "Der Ordner-Abgleich geht in Chrome und Edge auf dem Computer."));
    const o = await gemerkterOrdner();
    leeren(ordner, o && h("p", {}, "Verbunden mit ", h("b", {}, o.name)), h("div", { class: "reihe" }, h("button", { class: "knopf knopf-haupt", onclick: async () => { await ordnerSichern(app); zeichnen(); } }, o ? "Jetzt abgleichen" : "Ordner wählen"), o && h("button", { class: "knopf", onclick: async () => { await ordnerSichern(app, true); zeichnen(); } }, "Anderen Ordner wählen")));
  };
  zeichnen();
  return [h("p", {}, `${mz(d.length, "Dokument", "Dokumente")}, ${mb(groesse)} belegt.`),
    h("h2", {}, "Kopie in OneDrive"), h("p", { class: "leise" }, "Wähle auf dem Computer einen Ordner in deinem OneDrive. Die App legt dort alle PDFs sortiert nach Person, Immobilie und Jahr ab und ergänzt später nur, was neu ist."), ordner,
    h("h2", {}, "Alles als ZIP"), h("p", { class: "leise" }, "Eine Datei mit allen PDFs und einem Verzeichnis."), h("button", { class: "knopf", disabled: !d.length, onclick: () => alsZip(app, d, "Dossier") }, icon("laden"), "ZIP laden"),
    h("h2", {}, "Papierkorb"), h("p", { class: "leise" }, "Gelöschte Dokumente bleiben 30 Tage im Papierkorb."), h("a", { class: "knopf", href: "#/dokumente?korb=1" }, `Papierkorb öffnen (${app.S.dokumente.filter((x) => x.geloescht_am).length})`)];
}

const kleinMail = (x) => String(x || "").trim().toLowerCase();
function passwortZeigen(titel, email, passwort) {
  return dialog(titel, h("div", { class: "formular" }, h("p", {}, "Gib diese Angaben persönlich weiter. Das Passwort wird nur jetzt angezeigt."), h("p", {}, h("b", {}, email), h("br"), h("code", {}, passwort)), h("p", { class: "leise" }, "Beim ersten Anmelden verlangt Dossier ein eigenes Passwort.")), [{ text: "Fertig", art: "knopf knopf-haupt", wert: true }]);
}
// Was ein Konto sieht, in Worten
const sichtText = (S, m) => {
  if (siehtAlles(m)) return "Sieht alle gemeinsamen Unterlagen";
  const n = [...S.personen.filter((p) => m.frei_personen.includes(p.id)), ...S.immobilien.filter((i) => m.frei_immobilien.includes(i.id))].map((z) => z.name);
  return n.length ? `Sieht nur ${n.join(", ")}` : "Sieht noch nichts";
};
async function freigeben(app, m) {
  const { S } = app, wer = m.name || m.email;
  const w = { alles_sehen: siehtAlles(m), frei_personen: [...m.frei_personen], frei_immobilien: [...m.frei_immobilien] };
  const auswahl = h("div", { class: "formular" }), folge = h("div", { class: "freigabe-folge", role: "status" });
  const zeigen = () => {
    auswahl.hidden = w.alles_sehen;
    const neu = { ...m, ...w }, alle = app.aktive().filter((d) => d.sichtbarkeit !== "privat" || d.erstellt_von === m.user_id), l = alle.filter((d) => darfSehen(neu, d));
    const vert = S.vertraege.filter((v) => darfSehen(neu, v)).length;
    leeren(folge, h("p", {}, h("b", {}, `${wer} sieht damit ${l.length} von ${mz(alle.length, "Dokument", "Dokumenten")}`), S.vertraege.length > 0 && ` und ${vert} von ${mz(S.vertraege.length, "Vertrag", "Verträgen")}`, "."),
      l.length > 0 && !w.alles_sehen && h("details", { class: "hier" }, h("summary", {}, "Dokumente anzeigen"), h("ul", {}, l.slice().sort((a, b) => a.titel.localeCompare(b.titel, "de")).map((d) => h("li", {}, d.titel, d.absender && h("span", { class: "leise" }, `, ${d.absender}`))))));
  };
  leeren(auswahl,
    S.personen.length > 0 && gruppe("Personen", chips(S.personen, w.frei_personen, (x) => { w.frei_personen = x; zeigen(); })),
    S.immobilien.length > 0 && gruppe("Immobilien", chips(S.immobilien, w.frei_immobilien, (x) => { w.frei_immobilien = x; zeigen(); })),
    h("p", { class: "leise klein" }, "Gehört ein Dokument mehreren, genügt eine freigegebene Person oder Immobilie. Selbst hochgeladene Dokumente sieht das Konto immer."));
  zeigen();
  return dialog(`Was sieht ${wer}?`, h("div", { class: "formular" },
    feld("Zugriff", wahl([["frei", "Nur freigegebene Unterlagen"], ["alles", "Alle gemeinsamen Unterlagen"]], w.alles_sehen ? "alles" : "frei", (x) => { w.alles_sehen = x === "alles"; zeigen(); })), auswahl, folge),
  [{ text: "Speichern", art: "knopf knopf-haupt", tun: async () => { Object.assign(m, await app.daten.aendern("mitglieder", m.user_id, w, "user_id")); melden("Freigabe gespeichert"); return true; } }]);
}
function konten(app) {
  const { S } = app, admin = app.admin();
  const neu = async () => {
    const n = h("input", {}), e = h("input", { type: "email" }); let rolle = "leser", aus;
    await dialog("Konto anlegen", h("div", { class: "formular" }, feld("Name", n), feld("E-Mail", e), feld("Rechte", wahl(Object.entries(ROLLE), rolle, (x) => { rolle = x; }))), [{ text: "Anlegen", art: "knopf knopf-haupt", tun: async () => { aus = await app.daten.ki("konto_anlegen", { name: n.value, email: e.value, rolle }); } }]);
    if (!aus) return;
    // Ein neues Konto sieht nichts, bis hier etwas freigegeben ist
    try { await app.neuLaden(); const m = app.S.mitglieder.find((x) => kleinMail(x.email) === kleinMail(e.value)); if (m && m.rolle !== "admin") await freigeben(app, m); app.zeichnen(); }
    catch (f) { melden(f.message); }
    await passwortZeigen("Konto angelegt", e.value, aus.passwort);
  };
  // Zwei-Faktor und Startpasswort stehen nicht in der Mitgliederliste und kommen darum nach
  const sicher = new Map(S.mitglieder.map((m) => [m.user_id, h("small", { class: "konto-sicher" })]));
  if (admin) app.daten.kontenSicherheit().then((l) => l.forEach((z) => {
    sicher.get(z.user_id)?.replaceChildren(z.zwei_faktor ? "Zwei-Faktor eingeschaltet" : "Ohne Zwei-Faktor", z.startpasswort ? ", Startpasswort noch nicht gewechselt" : "");
  })).catch((f) => console.warn(f));
  return [h("p", { class: "leise" }, admin ? "Bestimme für jedes Konto, welche Unterlagen es sieht. Ein neues Konto sieht nichts, bis du etwas freigibst. Was als «Nur für mich» markiert ist, sieht nur, wer es hochgeladen hat." : "Ein Admin bestimmt, welche Unterlagen jedes Konto sieht."),
    h("div", { class: "liste" }, S.mitglieder.map((m) => h("div", { class: "eintrag konto" }, h("span", {}, h("b", {}, m.name || m.email), h("small", {}, m.email), admin && sicher.get(m.user_id)),
      admin && m.user_id !== S.ich.id ? h("span", { class: "reihe" }, wahl(Object.entries(ROLLE), m.rolle, async (x) => { try { Object.assign(m, await app.daten.aendern("mitglieder", m.user_id, { rolle: x }, "user_id")); melden("Gespeichert"); app.zeichnen(); } catch (f) { melden(f.message); app.zeichnen(); } }, { "aria-label": `Rechte von ${m.name || m.email}` }),
        h("button", { class: "knopf-text", onclick: async () => { const was = await dialog("Zugang zurücksetzen", h("p", {}, `Das bisherige Passwort von ${m.name || m.email} gilt danach nicht mehr. Bei einem verlorenen Handy setze auch die Zwei-Faktor-Anmeldung zurück.`), [{ text: "Passwort und Zwei-Faktor", wert: "beides" }, { text: "Nur Passwort", art: "knopf knopf-haupt", wert: "passwort" }]); if (was) { try { const r = await app.daten.ki("passwort_neu", { user_id: m.user_id, faktoren: was === "beides" }); await passwortZeigen("Neues Passwort", m.email, r.passwort); } catch (f) { melden(f.message); } } } }, "Zugang"),
        h("button", { class: "knopf-icon", "aria-label": "Konto entfernen", onclick: async () => { if (await fragen("Konto entfernen?", `${m.name || m.email} kann sich danach nicht mehr anmelden. Die gemeinsamen Dokumente bleiben.`, "Entfernen", true)) { try { await app.daten.ki("konto_entfernen", { user_id: m.user_id }); await app.neuLaden(); app.zeichnen(); } catch (f) { melden(f.message); } } } }, icon("korb"))) : h("span", { class: "leise" }, ROLLE[m.rolle]),
      admin && m.rolle !== "admin" ? h("button", { class: "freigabe", onclick: async () => { if (await freigeben(app, m)) app.zeichnen(); } }, icon("schloss", { class: "ic klein" }), h("span", {}, sichtText(S, m)), h("b", {}, "Ändern"))
        : h("span", { class: "freigabe" }, icon("schloss", { class: "ic klein" }), h("span", {}, sichtText(S, m)))))),
    admin && h("button", { class: "knopf", onclick: neu }, icon("plus"), "Konto anlegen")];
}
const AKTION = { freigabe: "Freigabe geändert", rechte: "Rechte geändert", papierkorb: "In den Papierkorb gelegt", wiederhergestellt: "Aus dem Papierkorb geholt", geloescht: "Endgültig gelöscht", download: "Heruntergeladen", konto_angelegt: "Konto angelegt", konto_entfernt: "Konto entfernt", zugang: "Zugang zurückgesetzt" };
function protokoll(app) {
  if (!app.admin()) return h("p", { class: "leise" }, "Das Protokoll sehen nur Admins.");
  const liste = h("div", {}, h("p", { class: "leise" }, "Wird geladen"));
  const wann = (z) => new Date(z).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  app.daten.protokoll().then((l) => leeren(liste, l.length ? h("div", { class: "liste" }, l.map((z) => h("div", { class: "eintrag" }, h("span", {}, h("b", {}, AKTION[z.aktion] ?? z.aktion), h("small", {}, z.ziel), h("small", {}, `${z.konto}, ${wann(z.zeit)}`)))))
    : h("p", {}, "Noch keine Einträge."))).catch((f) => leeren(liste, h("p", { class: "fehler" }, fehlerText(f))));
  return [h("p", { class: "leise" }, "Die letzten 200 Freigaben, Löschungen, Downloads und Änderungen an Konten. Das blosse Ansehen eines Dokuments steht nicht hier. Titel von «Nur für mich» bleiben verborgen."), liste];
}
function ki(app) {
  const { S } = app, summe = S.nutzung.reduce((s, x) => s + Number(x.kosten_usd), 0), admin = app.admin(), stand = h("p", { class: "leise" }, "Verbindung wird geprüft");
  app.daten.ki("status").then((r) => leeren(stand, r.ki ? "Claude ist verbunden." : "Der API-Schlüssel fehlt noch. Hinterlege in Supabase das Secret ANTHROPIC_API_KEY.")).catch((f) => { stand.className = "fehler"; stand.textContent = f.message; });
  const l = h("input", { inputmode: "decimal", value: String(S.haushalt.ki_limit_usd), disabled: !admin });
  return [stand, h("div", { class: "kennzeilen" }, h("div", {}, h("span", {}, "Diesen Monat verbraucht"), h("b", {}, `USD ${zahl(summe)}`), h("small", {}, "berechnet aus den Listenpreisen"))),
    h("h2", {}, "Sparmodus"), h("label", { class: "haken-zeile" }, h("input", { type: "checkbox", checked: S.haushalt.sparmodus, disabled: !admin, onchange: (e) => haushalt(app, { sparmodus: e.target.checked }) }), h("span", {}, "Immer das günstige Modell verwenden", h("small", {}, "Kostet einen Bruchteil, macht bei schwierigen Stapeln eher Fehler"))),
    h("h2", {}, "Monatslimit"), feld("Höchstens USD pro Monat", l, { hilfe: "Danach pausiert die KI bis zum nächsten Monat" }), admin && h("button", { class: "knopf", onclick: () => { const n = Number(l.value.replace(",", ".")); if (!(n >= 0 && n < 100000)) return melden("Bitte eine Zahl eingeben."); haushalt(app, { ki_limit_usd: n }); } }, "Speichern")];
}
// Zwei-Faktor-Anmeldung mit einer Authenticator-App
function zweiFaktor(app) {
  const el = h("div", { class: "zwei-faktor" }, h("p", { class: "leise" }, "Wird geladen"));
  const zeigen = async () => {
    const liste = await app.daten.faktoren();
    leeren(el, h("p", {}, liste.length ? "Eingeschaltet. Beim Anmelden brauchst du dein Passwort und einen Code." : "Ausgeschaltet. Schalte sie ein, dann reicht ein gestohlenes Passwort nicht mehr, um an die Dokumente zu kommen."),
      liste.length > 0 && h("div", { class: "liste" }, liste.map((f) => h("div", { class: "eintrag" }, h("span", {}, h("b", {}, f.friendly_name || "Authenticator-App"), h("small", {}, `seit ${f.created_at.slice(0, 10).split("-").reverse().join(".")}`)),
        h("button", { class: "knopf-icon", "aria-label": `${f.friendly_name} entfernen`, onclick: async () => {
          if (!(await fragen(`${f.friendly_name} entfernen?`, liste.length > 1 ? "Codes von diesem Gerät gelten danach nicht mehr." : "Danach reicht zum Anmelden wieder das Passwort allein.", "Entfernen", true))) return;
          try { await app.daten.faktorWeg(f.id); await zeigen(); melden("Entfernt"); } catch (x) { melden(x.message); }
        } }, icon("korb"))))),
      liste.length === 1 && h("p", { class: "leise" }, "Füge noch ein zweites Gerät hinzu, zum Beispiel ein Tablet. Sonst kommst du bei einem verlorenen Handy nur über Supabase wieder hinein."),
      h("button", { class: `knopf ${liste.length ? "" : "knopf-haupt"}`, onclick: einrichten }, liste.length ? "Zweites Gerät hinzufügen" : "Einschalten"));
  };
  const einrichten = async () => {
    let neu; try { neu = await app.daten.faktorNeu(); } catch (x) { return melden(x.message); }
    const code = codeFeld();
    const ok = await dialog("Zwei-Faktor einschalten", h("div", { class: "formular" },
      h("p", {}, "Scanne diesen Code mit einer Authenticator-App, zum Beispiel Microsoft Authenticator."), h("img", { class: "qr", src: neu.qr, alt: "QR-Code für die Authenticator-App", width: "190", height: "190" }),
      h("details", { class: "hier", open: matchMedia("(max-width: 859px)").matches }, h("summary", {}, "Die App ist auf diesem Gerät"), h("p", {}, h("a", { href: neu.link }, "In der Authenticator-App öffnen")), h("p", {}, "Oder diesen Schlüssel dort eintippen:"), h("p", {}, h("code", { class: "schluessel" }, neu.geheim)),
        h("button", { type: "button", class: "knopf", onclick: async () => { try { await navigator.clipboard.writeText(neu.geheim); melden("Schlüssel kopiert"); } catch { melden("Markiere den Schlüssel und kopiere ihn von Hand."); } } }, "Schlüssel kopieren")),
      feld("Sechsstelliger Code aus der App", code)), [{ text: "Einschalten", art: "knopf knopf-haupt", tun: async () => {
      const c = code.value.replace(/\D/g, "");
      if (c.length !== 6) { melden("Der Code hat sechs Ziffern."); return false; }
      await app.daten.codePruefen(c, neu.id); return "ok";
    } }]);
    if (ok === "ok") { melden("Zwei-Faktor-Anmeldung ist eingeschaltet"); await zeigen().catch((x) => melden(x.message)); }
  };
  zeigen().catch((x) => leeren(el, h("p", { class: "fehler" }, x.message)));
  return el;
}
function konto(app) {
  const a = h("input", { type: "password", autocomplete: "new-password" }), b = h("input", { type: "password", autocomplete: "new-password" });
  return [h("p", {}, "Angemeldet als ", h("b", {}, app.S.ich.email)), !app.alles() && h("p", { class: "leise" }, `${sichtText(app.S, app.ich()).replace(/^Sieht/, "Dein Konto sieht")}. Selbst hochgeladene Dokumente siehst du immer. Ein Admin kann das ändern.`), h("h2", {}, "Passwort ändern"),
    h("form", { class: "formular", onsubmit: async (e) => { e.preventDefault(); if (a.value.length < 10) return melden("Nimm mindestens 10 Zeichen."); if (a.value !== b.value) return melden("Die beiden Passwörter sind verschieden."); try { await app.daten.passwort(a.value); a.value = b.value = ""; melden("Passwort geändert. Andere Geräte sind abgemeldet."); } catch (f) { melden(f.message); } } },
      h("input", { type: "email", autocomplete: "username", value: app.S.ich.email, hidden: true }), feld("Neues Passwort", a), feld("Nochmals", b), h("button", { class: "knopf" }, "Passwort ändern")),
    h("h2", {}, "Zwei-Faktor-Anmeldung"), zweiFaktor(app),
    h("h2", {}, "Abmelden"), h("p", { class: "leise" }, "Gerät verloren oder verkauft? Melde von hier aus alle anderen Geräte ab. Das gilt sofort. Nach 30 Tagen musst du dich auf jedem Gerät neu anmelden."),
    h("div", { class: "reihe" }, h("button", { class: "knopf", onclick: async () => { try { await app.daten.abmelden(); } catch { /* ohne Netz trotzdem weiter */ } location.hash = ""; location.reload(); } }, "Abmelden"),
      h("button", { class: "knopf", onclick: async () => { try { await app.daten.abmelden("others"); melden("Alle anderen Geräte sind abgemeldet"); } catch (f) { melden(f.message); } } }, "Andere Geräte abmelden"))];
}
