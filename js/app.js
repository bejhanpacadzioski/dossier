// Dossier: Zustand, Navigation, Start
import { h, icon, leeren, melden, heute, plusMonate, mz, fehlerText } from "./hilf.js";
import * as einlesen from "./import.js";
import { uebersicht, fragen as frageAnsicht } from "./uebersicht.js";
import { dokumente } from "./dokumente.js";
import { dokument } from "./dokument.js";
import { vertraege, vertrag, fristen } from "./vertraege.js";
import { steuern } from "./steuern.js";
import { hinzufuegen } from "./hinzufuegen.js";
import { einstellungen } from "./einstellungen.js";

export const FAKTOR = { monatlich: 12, quartalsweise: 4, halbjaehrlich: 2, jaehrlich: 1, einmalig: 0 };
export const INTERVALL = { monatlich: "pro Monat", quartalsweise: "pro Quartal", halbjaehrlich: "pro Halbjahr", jaehrlich: "pro Jahr", einmalig: "einmalig" };
export const ART = { versicherung: "Versicherung", mitgliedschaft: "Mitgliedschaft", abo: "Abo", vertrag: "Vertrag", miete: "Miete", hypothek: "Hypothek", garantie: "Garantie" };
export const ARTEN = { versicherung: "Versicherungen", mitgliedschaft: "Mitgliedschaften", abo: "Abos", vertrag: "Verträge", miete: "Mietverträge", hypothek: "Hypotheken", garantie: "Garantien" };
export const TYPEN = ["Rechnung", "Police", "Vertrag", "Kontoauszug", "Steuerbeleg", "Lohnausweis", "Lohnabrechnung", "Quittung", "Mahnung", "Offerte", "Kündigung", "Bestätigung", "Brief", "Bescheid", "Ausweis", "Zeugnis", "Protokoll", "Plan", "Anleitung", "Garantieschein", "Sonstiges"];
export const FARBEN = ["blau", "gruen", "rot", "gelb", "violett", "tuerkis", "orange", "grau"];

let kette = Promise.resolve();
const app = {
  daten: null, S: null,
  ich: () => app.S.mitglieder.find((m) => m.user_id === app.S.ich.id),
  darf: () => app.ich()?.rolle !== "leser",
  admin: () => app.ich()?.rolle === "admin",
  alles: () => siehtAlles(app.ich()),
  gehe(hash) { if (location.hash === hash) app.zeichnen(); else location.hash = hash; },
  uebernehmen(tabelle, zeile) {
    if (!zeile) return;
    const l = app.S[tabelle], i = l.findIndex((x) => x.id === zeile.id);
    if (i < 0) l.push(zeile); else l[i] = zeile;
    app.geaendert();
  },
  entfernen(tabelle, id) { app.S[tabelle] = app.S[tabelle].filter((x) => x.id !== id); app.geaendert(); },
  fristenErsetzen(dokId, liste) { app.S.fristen = app.S.fristen.filter((f) => f.dokument_id !== dokId).concat(liste); app.geaendert(); },
  // Speichern mit Rückmeldung. Gibt die neue Zeile zurück oder null bei einem Fehler.
  // Nacheinander speichern: Wer rasch mehrere Personen antippt, soll am Ende genau diese Auswahl haben
  sichern(...a) { const l = kette.then(() => app.sofortSichern(...a)); kette = l.catch(() => {}); return l; },
  async sofortSichern(tabelle, id, werte) {
    try { const z = await app.daten.aendern(tabelle, id, werte); app.uebernehmen(tabelle, z); return z; }
    catch (f) { melden(f.message); return null; }
  },
  async neu(tabelle, zeile) { const z = await app.daten.einfuegen(tabelle, zeile); app.uebernehmen(tabelle, z); return z; },
  geaendert() { clearTimeout(app._t); app._t = setTimeout(() => { navZeichnen(); aktuell?.auffrischen?.(); }, 60); },
  zeichnen: () => zeichnen(),
  name(id) { return (app.S.personen.find((p) => p.id === id) || app.S.immobilien.find((i) => i.id === id))?.name ?? ""; },
  aktive: () => app.S.dokumente.filter((d) => !d.geloescht_am),
  zuPruefen: () => app.S.dokumente.filter((d) => !d.geloescht_am && d.status !== "abgelegt")
    .sort((a, b) => (a.herkunft === b.herkunft ? (a.erstellt_am < b.erstellt_am ? -1 : 1) : a.erstellt_am < b.erstellt_am ? -1 : 1)),
};

// Nächster Kündigungstermin, inklusive automatischer Verlängerung
export function kuendigung(v) {
  if (v.status !== "aktiv" || !v.ende) return null;
  const frist = v.kuendigungsfrist_monate ?? 0, jetzt = heute();
  let n = 0, ende = v.ende, bis = plusMonate(ende, -frist);
  while (bis < jetzt && v.verlaengerung_monate && n < 1200) { n += v.verlaengerung_monate; ende = plusMonate(v.ende, n); bis = plusMonate(ende, -frist); }
  return bis < jetzt ? null : { bis, ende };
}
export const kostenJahr = (v) => (v.status === "beendet" ? 0 : Number(v.betrag || 0) * FAKTOR[v.intervall]);

export function termine(S, tage = 3650) {
  const grenze = plusMonate(heute(), Math.round(tage / 30));
  const liste = S.fristen.filter((f) => !f.erledigt_am).map((f) => ({ ...f, frist: f }));
  for (const v of S.vertraege) {
    const k = kuendigung(v);
    if (k && v.kuendigungsfrist_monate !== null) liste.push({ id: `v-${v.id}`, titel: `Letzter Kündigungstermin: ${v.name}${v.anbieter ? `, ${v.anbieter}` : ""}`, datum: k.bis, art: "kuendigung", vertrag_id: v.id, dokument_id: null });
  }
  return liste.filter((t) => t.datum <= grenze).sort((a, b) => (a.datum < b.datum ? -1 : 1));
}

// ---------------------------------------------------------------- Gemeinsame Bausteine
export const farbeVon = (z) => `var(--o-${z.farbe || "grau"})`;
export function marken(S, d) {
  const alle = [...d.personen.map((i) => S.personen.find((p) => p.id === i)), ...d.immobilien.map((i) => S.immobilien.find((p) => p.id === i))].filter(Boolean);
  return h("span", { class: "marken" }, alle.map((z) => h("span", { class: "marke" }, h("i", { style: { background: farbeVon(z) } }), z.name)));
}
export function chips(liste, gewaehlt, aendern, aus = false) {
  const set = new Set(gewaehlt);
  return h("div", { class: "chips" }, liste.map((z) => h("button", {
    type: "button", class: "chip", "aria-pressed": String(set.has(z.id)), disabled: aus,
    onclick: (e) => {
      const um = () => (set.has(z.id) ? set.delete(z.id) : set.add(z.id));
      um(); if (aendern([...set]) === false) return um(); // abgelehnt: Auswahl bleibt, wie sie war
      e.currentTarget.setAttribute("aria-pressed", String(set.has(z.id)));
    },
  }, h("i", { style: { background: farbeVon(z) } }), z.name, icon("haken", { class: "ic klein" }))));
}
// Für mehrere Dokumente zugleich: jede Person einzeln dazu- oder wegnehmen, alle anderen bleiben, wie sie sind.
// «mengen» sind die heutigen Zuordnungen, «aendern» bekommt nur die angetippten: { id: true | false }
export function chipsMehrere(liste, mengen, aendern) {
  const neu = {};
  return h("div", { class: "chips" }, liste.map((z) => {
    const n = mengen.filter((m) => m.includes(z.id)).length;
    return h("button", { type: "button", class: "chip", "aria-pressed": n === 0 ? "false" : n === mengen.length ? "true" : "mixed",
      onclick: (e) => { const an = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", String(an)); neu[z.id] = an; aendern(neu); },
    }, h("i", { style: { background: farbeVon(z) } }), z.name, h("small", {}, `${n} von ${mengen.length}`), icon("haken", { class: "ic klein" }));
  }));
}
export const feld = (name, eingabe, eig = {}) => h("label", { class: `feld ${eig.class || ""} ${eig.unsicher ? "unsicher" : ""}` }, h("span", { class: "feld-name" }, name, eig.unsicher && h("em", {}, "bitte prüfen")), eingabe, eig.hilfe && h("small", {}, eig.hilfe));
export const gruppe = (name, inhalt, eig = {}) => h("div", { class: `feld ${eig.class || ""} ${eig.unsicher ? "unsicher" : ""}`, role: "group", "aria-label": name }, h("span", { class: "feld-name" }, name, eig.unsicher && h("em", {}, "bitte prüfen")), inhalt, eig.hilfe && h("small", {}, eig.hilfe));
export const wahl = (optionen, wert, aendern, eig = {}) => h("select", { value: wert ?? "", onchange: (e) => aendern(e.target.value), ...eig }, optionen.map((o) => (Array.isArray(o) ? h("option", { value: o[0] }, o[1]) : h("option", { value: o }, o || "–"))));
export const kopf = (titel, ...rechts) => h("header", { class: "seiten-kopf" }, h("h1", {}, titel), h("div", { class: "reihe" }, rechts));
export const leer = (titel, text, ...knoepfe) => h("div", { class: "leer" }, h("h2", {}, titel), h("p", {}, text), h("div", { class: "reihe" }, knoepfe));
// Freigaben: dieselbe Regel wie in der Datenbank, hier nur zum Anzeigen. Durchgesetzt wird sie dort.
export const siehtAlles = (m) => m?.rolle === "admin" || m?.alles_sehen !== false;
export const darfSehen = (m, d) => d.erstellt_von === m.user_id || (d.sichtbarkeit !== "privat" && (siehtAlles(m)
  || d.personen.some((i) => m.frei_personen.includes(i)) || d.immobilien.some((i) => m.frei_immobilien.includes(i))));
// Jedes abgelegte Dokument gehört mindestens einer Person oder einer Immobilie
export const zugeordnet = (d) => d.personen.length + d.immobilien.length > 0;
export const steuerText = (jahr) => (jahr ? `Steuerrelevant ${jahr}` : "Nicht steuerrelevant");
// Jahre zum Auswählen: nächstes Jahr bis neun Jahre zurück, dazu ein bereits gesetztes
export const steuerWahl = (gesetzt) => [...new Set([gesetzt, ...Array.from({ length: 11 }, (_, i) => new Date().getFullYear() + 1 - i)])].filter(Boolean).sort((a, b) => b - a).map((j) => [String(j), steuerText(j)]);
// Gehört das Dokument zu einem anderen, das nicht im Papierkorb liegt?
export const verwiesen = (d) => !!d.gehoert_zu && app.S.dokumente.some((x) => x.id === d.gehoert_zu && !x.geloescht_am);
// Kategorie, Typ und Steuerjahr als kleine Tags. Mit «ziel» werden sie zu Links, die danach filtern.
export const tags = (d, ziel) => [["kategorie", d.kategorie], ["typ", d.typ === d.kategorie ? "" : d.typ], ["steuer", d.steuerjahr && String(d.steuerjahr), d.steuerjahr && steuerText(d.steuerjahr)], ["status", verwiesen(d) ? "zusammen" : d.unvollstaendig && "fehlt", verwiesen(d) ? "Zusammenfügen?" : "Seiten fehlen"]].filter(([, w]) => w)
  .map(([k, w, t = w]) => h(ziel ? "a" : "span", { class: `tag tag-${k}`, href: ziel && ziel({ [k]: w }), title: ziel && `Nur ${t} zeigen` }, t));
export const dokZeile = (S, d, ausschnitt) => h("a", { class: "dok-zeile", href: `#/dokument/${d.id}` },
  h("span", { class: "dok-titel", title: d.titel }, d.sichtbarkeit === "privat" && icon("schloss", { class: "ic klein" }), d.titel),
  h("span", { class: "dok-meta" }, h("span", { class: "dok-neben" }, d.datum && h("span", { class: "dok-datum" }, d.datum.slice(2).split("-").reverse().join(".")), d.absender), marken(S, d), tags(d)),
  ausschnitt && h("span", { class: "dok-ausschnitt" }, ausschnitt),
  d.betrag !== null && h("span", { class: "dok-betrag" }, betragKurz(d)));
// CHF ist der Normalfall, darum steht nur eine fremde Währung dabei
export const betragKurz = (d) => `${d.waehrung === "CHF" ? "" : `${d.waehrung} `}${Number(d.betrag).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, "’")}`;

// ---------------------------------------------------------------- Navigation
const SEITEN = {
  "": uebersicht, dokumente, dokument, vertraege, vertrag, fristen, steuern, hinzufuegen, einstellungen, frage: frageAnsicht,
  pruefen: (a) => { const d = a.zuPruefen().find((x) => x.status !== "analyse") ?? a.zuPruefen()[0]; return d ? dokument(a, [d.id]) : leer("Alles geprüft", "Es wartet kein Dokument auf dich.", h("a", { class: "knopf knopf-haupt", href: "#/hinzufuegen" }, "Dokumente hinzufügen")); },
};
const NAV = [["", "start", "Übersicht"], ["dokumente", "blatt", "Dokumente"], ["hinzufuegen", "plus", "Hinzufügen"], ["vertraege", "vertrag", "Verträge"], ["fristen", "frist", "Fristen"], ["steuern", "stern", "Steuern"], ["einstellungen", "rad", "Einstellungen"]];
let aktuell, inhalt, nav;

function navZeichnen() {
  if (!nav) return;
  const wo = (location.hash.slice(2).split(/[/?]/)[0] || "").replace("dokument", "dokumente").replace("dokumentee", "dokumente").replace(/^vertrag$/, "vertraege");
  const n = app.zuPruefen().length, f = termine(app.S, 0).length;
  leeren(nav, h("a", { class: "marke-app", href: "#/" }, h("b", {}, "Dossier"), h("span", {}, app.S.haushalt.name)),
    NAV.filter(([k]) => k !== "hinzufuegen" || app.darf()).map(([k, i, t]) => h("a", { href: `#/${k}`, class: `nav nav-${k || "start"}`, "aria-current": wo === k ? "page" : null }, icon(i), h("span", {}, t),
      k === "dokumente" && n > 0 && h("em", { title: `${n} zu prüfen` }, n), k === "fristen" && f > 0 && h("em", { class: "warn", title: `${f} fällig` }, f))),
    app.daten.demo && h("p", { class: "nav-demo" }, "Demo mit erfundenen Daten"));
}

function zeichnen() {
  const [pfad, frage = ""] = location.hash.replace(/^#\/?/, "").split("?");
  const [seite, ...rest] = pfad.split("/");
  const machen = SEITEN[seite] ?? uebersicht;
  aktuell?.verlassen?.();
  try { aktuell = machen(app, rest, new URLSearchParams(frage)); }
  catch (f) { console.error(f); aktuell = leer("Diese Seite lässt sich nicht anzeigen", fehlerText(f), h("a", { class: "knopf", href: "#/" }, "Zur Übersicht")); }
  leeren(inhalt, aktuell);
  inhalt.dataset.seite = seite || "start";
  navZeichnen();
}

function huelle() {
  nav = h("nav", { class: "leiste", "aria-label": "Hauptnavigation" });
  inhalt = h("main", { id: "inhalt" });
  leeren(document.body, nav, inhalt, h("a", { class: "rad-mobil", href: "#/einstellungen", "aria-label": "Einstellungen" }, icon("rad")));
  addEventListener("hashchange", () => { zeichnen(); scrollTo(0, 0); });
  // Dateien überall ablegen
  addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); document.body.classList.add("zieht"); } });
  addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("zieht"); });
  addEventListener("drop", (e) => {
    document.body.classList.remove("zieht");
    if (!e.dataTransfer?.files.length || !app.darf()) return;
    e.preventDefault(); app.abgelegt = [...e.dataTransfer.files]; app.gehe("#/hinzufuegen");
  });
  addEventListener("beforeunload", (e) => { if (einlesen.laeuft()) e.preventDefault(); });
  einlesen.lauf.hoerer.add(() => app.geaendert());
  let zuletzt = Date.now();
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || Date.now() - zuletzt < 60000 || einlesen.laeuft() || app.daten.demo) return;
    zuletzt = Date.now();
    try { await neuLaden(); app.geaendert(); } catch { /* offline: alter Stand bleibt */ }
  });
}

async function neuLaden() {
  const ich = app.S?.ich ?? (await app.daten.sitzung());
  const neu = await app.daten.laden();
  // Mitten in der Arbeit abgemeldet oder abgelaufen: neu starten, dann erscheint die Anmeldung
  if (app.S?.haushalt && !neu.haushalt) { location.reload(); throw new Error("Deine Anmeldung ist abgelaufen."); }
  app.S = { ich, ...neu };
}
app.neuLaden = neuLaden;

// ---------------------------------------------------------------- Anmeldung
function anmeldung(hinweis = "") {
  const fehler = h("p", { class: "fehler", role: "alert" }, hinweis);
  const f = h("form", { class: "anmeldung", onsubmit: async (e) => {
    e.preventDefault();
    const b = f.querySelector("button"); b.disabled = true; fehler.textContent = "";
    try { await app.daten.anmelden(f.email.value.trim(), f.passwort.value); await losgehts(); }
    catch (x) { fehler.textContent = x.message; b.disabled = false; }
  } }, h("div", { class: "marke-app" }, h("b", {}, "Dossier")), feld("E-Mail", h("input", { name: "email", type: "email", autocomplete: "username", required: true })),
    feld("Passwort", h("input", { name: "passwort", type: "password", autocomplete: "current-password", required: true })), fehler, h("button", { class: "knopf knopf-haupt" }, "Anmelden"));
  leeren(document.body, f);
}

// Zweiter Schritt der Anmeldung, wenn das Konto eine Authenticator-App verlangt
function codeFrage() {
  const fehler = h("p", { class: "fehler", role: "alert" }), code = codeFeld(), knopf = h("button", { class: "knopf knopf-haupt" }, "Weiter");
  leeren(document.body, h("form", { class: "anmeldung", onsubmit: async (e) => {
    e.preventDefault();
    knopf.disabled = true; fehler.textContent = "";
    try { await app.daten.codePruefen(code.value.replace(/\D/g, "")); await losgehts(); }
    catch (x) { fehler.textContent = x.message; knopf.disabled = false; code.select(); }
  } }, h("div", { class: "marke-app" }, h("b", {}, "Dossier")), feld("Code aus der Authenticator-App", code), fehler, knopf,
    anderesKonto(),
    h("p", { class: "leise" }, "Gerät verloren? Ein anderer Admin kann dein Konto unter Einstellungen, Konten zurücksetzen.")));
  code.focus();
}
export const codeFeld = () => h("input", { name: "code", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9 ]{6,7}", maxlength: "7", required: true, class: "code-feld", title: "Sechs Ziffern" });

const anderesKonto = () => h("button", { type: "button", class: "knopf-text", onclick: async () => { try { await app.daten.abmelden(); } catch { /* trotzdem weiter */ } location.reload(); } }, "Mit anderem Konto anmelden");

// Das Startpasswort kennt auch der Admin. Darum gibt die Datenbank erst etwas frei, wenn es gewechselt ist.
function neuesPasswort() {
  const fehler = h("p", { class: "fehler", role: "alert" }), knopf = h("button", { class: "knopf knopf-haupt" }, "Passwort speichern");
  const eingabe = (name) => h("input", { name, type: "password", autocomplete: "new-password", required: true, minlength: "10" });
  const a = eingabe("neu"), b = eingabe("nochmals");
  leeren(document.body, h("form", { class: "anmeldung", onsubmit: async (e) => {
    e.preventDefault(); fehler.textContent = "";
    if (a.value !== b.value) { fehler.textContent = "Die beiden Passwörter sind verschieden."; return; }
    knopf.disabled = true;
    try { await app.daten.passwort(a.value); await losgehts(); }
    catch (x) { fehler.textContent = fehlerText(x); knopf.disabled = false; }
  } }, h("div", { class: "marke-app" }, h("b", {}, "Dossier")), h("p", {}, "Setze zuerst ein eigenes Passwort. Das Startpasswort gilt danach nicht mehr."),
    feld("Neues Passwort", a, { hilfe: "Mindestens 10 Zeichen" }), feld("Nochmals", b), fehler, knopf, anderesKonto()));
  a.focus();
}

async function losgehts() {
  const stand = await app.daten.sitzungPruefen();
  if (stand === "abgelaufen") {
    try { await app.daten.abmelden(); } catch { /* auf dem Server ist sie schon beendet */ }
    return anmeldung("Deine Anmeldung ist abgelaufen. Melde dich neu an.");
  }
  if (stand === "code") return codeFrage();
  if (stand === "startpasswort") return neuesPasswort();
  leeren(document.body, h("p", { class: "start-laden" }, "Dossier wird geöffnet"));
  await neuLaden();
  if (!app.S.haushalt) {
    try { await app.daten.einrichten("Familie"); await neuLaden(); }
    catch (f) {
      leeren(document.body, h("div", { class: "anmeldung" }, leer("Kein Zugriff", f.message, h("button", { class: "knopf", onclick: async () => { await app.daten.abmelden(); location.reload(); } }, "Abmelden"))));
      return;
    }
  }
  huelle();
  zeichnen();
  papierkorbLeeren();
  // Was beim letzten Mal mitten im Auslesen abgebrochen wurde, automatisch zu Ende bringen
  if (app.darf()) app.S.dokumente.filter((d) => d.status === "analyse" && !d.geloescht_am && d.erstellt_von === app.S.ich.id && Date.now() - new Date(d.geaendert_am) > 5 * 60000)
    .forEach((d) => einlesen.dokumentAuslesen(app, d.id).catch(() => {}));
}

// Endgültig löschen, was seit über 30 Tagen im Papierkorb liegt
async function papierkorbLeeren() {
  if (!app.darf()) return;
  const alt = app.S.dokumente.filter((d) => d.geloescht_am && Date.now() - new Date(d.geloescht_am) > 30 * 864e5);
  for (const d of alt) { try { await endgueltigLoeschen(d); } catch (f) { console.warn(f); } }
}
export async function endgueltigLoeschen(d) {
  await app.daten.dateienLoeschen([d.datei_pfad]);
  await app.daten.loeschen("dokumente", d.id);
  app.S.fristen = app.S.fristen.filter((f) => f.dokument_id !== d.id);
  app.entfernen("dokumente", d.id);
}

(async () => {
  const echt = window.DOSSIER?.url && window.DOSSIER?.key;
  // Fremde Seiten dürfen das Archiv nicht unsichtbar einbetten und Klicks abfangen
  if (echt && window.top !== window.self) return leeren(document.body, h("p", { class: "start-laden" }, h("a", { href: location.href, target: "_blank", rel: "noopener" }, "Dossier in einem eigenen Fenster öffnen")));
  if ("serviceWorker" in navigator && window.DOSSIER?.offline !== false && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  try {
    app.daten = echt ? (await import("./daten.js")).supabaseDaten() : (await import("./demo.js")).demoDaten();
    if (await app.daten.sitzung()) await losgehts(); else anmeldung();
  } catch (f) {
    console.error(f);
    leeren(document.body, h("div", { class: "anmeldung" }, leer("Dossier lässt sich nicht öffnen", fehlerText(f), h("button", { class: "knopf knopf-haupt", onclick: () => location.reload() }, "Nochmals versuchen"))));
  }
})();
if (location.hostname === "localhost") window.__app = app;
