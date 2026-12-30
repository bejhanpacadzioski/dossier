// Dokumentliste mit Suche, Filtern, eigenen Spalten, Ansichten und Sammelbearbeitung
import { h, icon, leeren, datum, zahl, mz, melden, dialog, fragen, geld } from "./hilf.js";
import { TYPEN, marken, tags, steuerText, steuerWahl, chipsMehrere, zugeordnet, feld, gruppe, wahl, kopf, leer, dokZeile, betragKurz, endgueltigLoeschen, verwiesen, darfSehen } from "./app.js";
import { alsZip } from "./export.js";

const PASST = {
  person: (d, w) => (w === "gemeinsam" ? d.personen.length > 1 : w === "ohne" ? !d.personen.length && !d.immobilien.length : d.personen.includes(w)),
  kategorie: (d, w) => d.kategorie === w,
  typ: (d, w) => d.typ === w,
  jahr: (d, w) => (d.datum || "").startsWith(w),
  steuer: (d, w) => (w === "ja" ? !!d.steuerjahr : w === "nein" ? !d.steuerjahr : String(d.steuerjahr) === w),
  status: (d, w) => (w === "original" ? d.original_noetig : w === "privat" ? d.sichtbarkeit === "privat" : w === "pruefen" ? d.status !== "abgelegt" : w === "fehlt" ? d.unvollstaendig : w === "zusammen" ? verwiesen(d) : w === "bezahlt" ? !!d.bezahlt_am : w === "offen" ? ["Rechnung", "Mahnung"].includes(d.typ) && !d.bezahlt_am : true),
  vertrag: (d, w) => d.vertrag_id === w,
  immobilie: (d, w) => d.immobilien.includes(w),
};
const FILTER = Object.keys(PASST);

export function spaltenDef(S) {
  const text = (k) => (d) => d[k] || "";
  return [
    { k: "titel", n: "Titel", w: text("titel"), fest: true },
    { k: "absender", n: "Absender", w: text("absender"), std: true },
    { k: "datum", n: "Datum", w: text("datum"), z: (d) => datum(d.datum), std: true },
    { k: "typ", n: "Typ", w: text("typ") },
    { k: "kategorie", n: "Kategorie", w: text("kategorie") },
    { k: "wer", n: "Gehört zu", w: (d) => [...d.personen, ...d.immobilien].map((i) => (S.personen.find((p) => p.id === i) || S.immobilien.find((p) => p.id === i))?.name).join(", "), z: (d) => marken(S, d), std: true },
    { k: "betrag", n: "Betrag", w: (d) => (d.betrag === null ? null : Number(d.betrag)), z: (d) => (d.betrag === null ? "" : betragKurz(d)), zahl: true, std: true },
    { k: "bezahlt_am", n: "Bezahlt am", w: text("bezahlt_am"), z: (d) => (d.bezahlt_am ? datum(d.bezahlt_am) : ""), std: S.dokumente.some((d) => d.bezahlt_am) },
    { k: "nummer", n: "Nummer", w: text("nummer") },
    { k: "vertrag", n: "Vertrag", w: (d) => S.vertraege.find((v) => v.id === d.vertrag_id)?.name || "" },
    { k: "steuerjahr", n: "Steuerrelevant", w: (d) => d.steuerjahr, zahl: true },
    { k: "original_ort", n: "Original liegt", w: text("original_ort") },
    { k: "tags", n: "Tags", w: (d) => d.tags.join(", ") },
    ...S.spalten.map((s) => ({ k: `x:${s.schluessel}`, n: s.name, w: (d) => d.extras?.[s.schluessel] ?? "", zahl: s.typ === "zahl", std: true,
      z: (d) => { const w = d.extras?.[s.schluessel]; return w === undefined ? "" : s.typ === "datum" ? datum(w) : s.typ === "janein" ? (w ? "Ja" : "Nein") : s.typ === "zahl" ? zahl(w) : w; } })),
  ];
}

export const filtern = (S, liste, f) => liste.filter((d) => FILTER.every((k) => !f[k] || PASST[k](d, f[k])));

const lies = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const merke = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privater Modus */ } };

export function dokumente(app, _, p) {
  const { S } = app, korb = p.get("korb") === "1";
  const f = Object.fromEntries(FILTER.map((k) => [k, p.get(k) || ""])), q = p.get("q") || "";
  let sort = p.get("sort") || (q ? "" : "-datum"), menge = 100, treffer = null;
  const markiert = new Set();
  const def = spaltenDef(S);
  let sichtbar = lies("dossier-spalten", null) ?? def.filter((s) => s.std).map((s) => s.k);

  const ziel = (neu) => {
    const w = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, ...f, sort: p.get("sort") || "", ...neu })) if (v) w.set(k, v);
    return `#/dokumente${[...w].length ? "?" + w : ""}`;
  };
  const eingabe = h("input", { type: "search", value: q, placeholder: "In allen Dokumenten suchen", "aria-label": "In allen Dokumenten suchen", enterkeyhint: "search" });
  const aktiv = app.aktive();
  const einzig = (w) => [...new Set(aktiv.map(w).filter(Boolean))].map(String).sort().reverse();
  const paare = (l) => l.map((x) => [x, x]);
  const auswahl = {
    person: ["Person", [...S.personen.map((x) => [x.id, x.name]), ["gemeinsam", "Gemeinsam"], ["ohne", "Ohne Zuordnung"]]],
    kategorie: ["Kategorie", paare(S.haushalt.kategorien)],
    steuer: ["Steuerrelevant", [...einzig((d) => d.steuerjahr).map((j) => [j, steuerText(j)]), ["ja", "Alle Jahre"], ["nein", steuerText()]]],
    typ: ["Typ", paare(TYPEN)],
    jahr: ["Jahr", paare(einzig((d) => d.datum?.slice(0, 4)))],
    status: ["Status", [["pruefen", "Zu prüfen"], ["fehlt", "Seiten fehlen"], ["zusammen", "Zusammenfügen?"], ["bezahlt", "Bezahlt"], ["offen", "Rechnung ohne Valuta"], ["original", "Original aufbewahren"], ["privat", "Nur für mich"]]],
    immobilie: ["Immobilie", S.immobilien.map((x) => [x.id, x.name])],
  };
  // Nur zeigen, was die Liste wirklich einschränkt: Werte ohne Dokument und Filter ohne Wirkung fallen weg
  function filter(k) {
    const [name, alle] = auswahl[k], rest = gefunden(filtern(S, aktiv, { ...f, [k]: "" }));
    const opt = alle.map(([w, t]) => [w, t, rest.filter((d) => PASST[k](d, w)).length]).filter(([w, , n]) => n > 0 || w === f[k]);
    if (!f[k] && !opt.some(([, , n]) => n < rest.length)) return null;
    return wahl([["", name], ...opt.map(([w, t, n]) => [w, `${t} (${n})`])], f[k], (v) => app.gehe(ziel({ [k]: v })), { class: `filter ${f[k] ? "an" : ""}`, "aria-label": `Nach ${name} filtern` });
  }
  const gefunden = (l) => (treffer ? l.filter((d) => treffer.some((t) => t.id === d.id)) : l);
  const anzahl = FILTER.filter((k) => f[k]).length;
  const v = S.vertraege.find((x) => x.id === f.vertrag);

  const tab = h("div", {}), fuss = h("div", {}), leiste = h("div", { class: "filterleiste", hidden: true });
  const el = h("div", { class: "dokumente" },
    kopf(korb ? "Papierkorb" : "Dokumente", !korb && app.darf() && h("a", { class: "knopf knopf-haupt nur-gross", href: "#/hinzufuegen" }, icon("plus"), "Hinzufügen")),
    !korb && h("form", { class: "suchfeld", role: "search", onsubmit: (e) => { e.preventDefault(); app.gehe(ziel({ q: eingabe.value.trim(), sort: "" })); } }, icon("suche"), eingabe, h("button", { class: "knopf" }, "Suchen")),
    !korb && S.ansichten.length > 0 && h("div", { class: "ansichten" }, S.ansichten.map((a) => h("span", { class: "ansicht" }, h("a", { href: `#/dokumente?${new URLSearchParams(a.filter)}` }, a.name),
      h("button", { class: "knopf-icon", "aria-label": `Ansicht «${a.name}» löschen`, onclick: async () => { try { await app.daten.loeschen("ansichten", a.id); app.entfernen("ansichten", a.id); app.zeichnen(); } catch (x) { melden(x.message); } } }, icon("zu"))))),
    leiste, tab, fuss);

  let leisteStand = "";
  function leisteFuellen() {
    if (korb) return;
    const teile = [...Object.keys(auswahl).filter((k) => k !== "immobilie").map(filter), v && h("span", { class: "filter an fest" }, v.name), filter("immobilie"),
      (anzahl > 0 || q) && h("a", { class: "knopf-text", href: "#/dokumente" }, "Alle anzeigen"), (anzahl > 0 || q) && h("button", { class: "knopf-text", onclick: ansichtSpeichern }, "Ansicht speichern")].filter(Boolean);
    const stand = teile.map((t) => t.textContent).join("|");
    if (stand === leisteStand) return; // offene Auswahl nicht unter dem Finger austauschen
    leisteStand = stand;
    leiste.hidden = !teile.length;
    leeren(leiste, teile);
  }
  async function ansichtSpeichern() {
    const n = h("input", { required: true, placeholder: "z. B. Heizöl Dorfstrasse" });
    await dialog("Ansicht speichern", feld("Name", n), [{ text: "Speichern", art: "knopf knopf-haupt", tun: async () => {
      if (!n.value.trim()) return false;
      await app.neu("ansichten", { name: n.value.trim(), filter: Object.fromEntries(p) }); app.zeichnen();
    } }]);
  }

  const liste = () => {
    let l = korb ? S.dokumente.filter((d) => d.geloescht_am) : filtern(S, app.aktive(), f);
    if (treffer) { const r = new Map(treffer.map((t, i) => [t.id, i])); l = l.filter((d) => r.has(d.id)); if (!sort) return l.sort((a, b) => r.get(a.id) - r.get(b.id)); }
    const ab = sort.startsWith("-") ? -1 : 1, s = def.find((x) => x.k === sort.replace("-", "")) ?? def[2];
    return l.sort((a, b) => {
      const x = s.w(a), y = s.w(b), lx = x === "" || x === null || x === undefined, ly = y === "" || y === null || y === undefined;
      if (lx || ly) return lx - ly; // Leere immer am Schluss
      return ab * (typeof x === "number" ? x - y : String(x).localeCompare(String(y), "de", { numeric: true }));
    });
  };
  const ausschnitt = (d) => {
    const t = treffer?.find((x) => x.id === d.id)?.ausschnitt;
    return t && t.includes("⟦") ? t.split(/[⟦⟧]/).map((s, i) => (i % 2 ? h("mark", {}, s) : s)) : null;
  };

  function zeichnen() {
    if (q && !treffer) return;
    leisteFuellen();
    const l = liste(), teil = l.slice(0, menge), summe = l.reduce((a, d) => a + (d.waehrung === "CHF" ? Number(d.betrag || 0) : 0), 0);
    const spalten = def.filter((s) => s.fest || sichtbar.includes(s.k));
    if (!l.length) {
      leeren(tab, korb ? leer("Der Papierkorb ist leer", "Gelöschte Dokumente bleiben hier 30 Tage liegen.") : q ? leer("Nichts gefunden", `Zu «${q}» gibt es kein passendes Dokument. Versuche weniger Wörter oder einen Teil davon.`, h("a", { class: "knopf", href: `#/frage?f=${encodeURIComponent(q)}` }, "Archiv fragen"))
        : aktiv.length ? leer("Keine Dokumente mit diesen Filtern", "Entferne einen Filter, um mehr zu sehen.", h("a", { class: "knopf", href: "#/dokumente" }, "Alle anzeigen")) : !app.alles() && !app.darf() ? leer("Noch nichts freigegeben", "Ein Admin bestimmt unter Einstellungen, Konten, welche Unterlagen du siehst.") : leer("Noch keine Dokumente", "Lade einen Scan hoch, um zu beginnen.", app.darf() && h("a", { class: "knopf knopf-haupt", href: "#/hinzufuegen" }, "Dokumente hinzufügen")));
      return leeren(fuss);
    }
    const haken = (d) => h("input", { type: "checkbox", checked: markiert.has(d.id), "aria-label": `«${d.titel}» auswählen`, onchange: (e) => { e.target.checked ? markiert.add(d.id) : markiert.delete(d.id); leisteZeichnen(); } });
    leeren(tab,
      h("div", { class: "listen-kopf" }, h("span", {}, mz(l.length, "Dokument", "Dokumente"), summe > 0 && !korb && `, Summe CHF ${zahl(summe)}`),
        h("span", { class: "reihe" },
          q && h("a", { class: "knopf-text", href: `#/frage?f=${encodeURIComponent(q)}` }, icon("frage"), "Archiv fragen"),
          !korb && h("button", { class: "knopf-text", "aria-label": "Exportieren", onclick: () => exportieren(l) }, icon("laden"), h("span", { class: "nur-gross" }, "Exportieren")),
          !korb && h("button", { class: "knopf-text nur-gross", onclick: spaltenWahl }, icon("spalten"), "Spalten"))),
      h("div", { class: "tabelle-rahmen nur-gross" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", { class: "haken" }, h("input", { type: "checkbox", "aria-label": "Alle auswählen", checked: l.every((d) => markiert.has(d.id)), onchange: (e) => { l.forEach((d) => (e.target.checked ? markiert.add(d.id) : markiert.delete(d.id))); zeichnen(); } })),
        spalten.map((s) => { const an = sort.replace("-", "") === s.k; return h("th", { class: s.zahl ? "zahl" : "", "aria-sort": an ? (sort[0] === "-" ? "descending" : "ascending") : null }, h("button", { onclick: () => { sort = sort === s.k ? `-${s.k}` : s.k; zeichnen(); } }, s.n)); }))),
      h("tbody", {}, teil.map((d) => h("tr", { onclick: (e) => { if (!e.target.closest("a,input,button")) app.gehe(`#/dokument/${d.id}`); } }, h("td", { class: "haken" }, haken(d)),
        spalten.map((s) => h("td", { class: `${s.zahl ? "zahl" : ""} sp-${s.k.replace(/\W/g, "-")}` }, s.k === "titel" ? [h("span", { class: "titel-zeile" }, d.sichtbarkeit === "privat" && icon("schloss", { class: "ic klein" }), h("a", { class: "titel-link", title: d.titel, href: `#/dokument/${d.id}` }, d.titel), d.status !== "abgelegt" && h("span", { class: "stempel" }, { analyse: "wird gelesen", fehler: "Fehler" }[d.status] ?? "prüfen"), h("span", { class: "tag-gruppe" }, tags(d, korb ? null : ziel))), ausschnitt(d) && h("span", { class: "dok-ausschnitt" }, ausschnitt(d))] : s.z ? s.z(d) : s.w(d)))))))),
      h("div", { class: "liste nur-klein" }, teil.map((d) => dokZeile(S, d, ausschnitt(d)))),
      l.length > menge && h("button", { class: "knopf breit", onclick: () => { menge += 200; zeichnen(); } }, `Weitere ${Math.min(200, l.length - menge)} anzeigen`));
    leisteZeichnen();
  }

  function leisteZeichnen() {
    const w = S.dokumente.filter((d) => markiert.has(d.id));
    if (!w.length) return leeren(fuss);
    const knopf = (t, tun, art = "knopf") => h("button", { class: art, onclick: tun }, t);
    leeren(fuss, h("div", { class: "sammel-leiste" }, h("b", {}, `${w.length} ausgewählt`),
      korb ? app.darf() && [knopf("Wiederherstellen", async () => { for (const d of w) await app.sichern("dokumente", d.id, { geloescht_am: null }); markiert.clear(); zeichnen(); }),
        knopf("Endgültig löschen", async () => { if (await fragen("Endgültig löschen?", `${mz(w.length, "Dokument wird", "Dokumente werden")} samt PDF gelöscht. Das lässt sich nicht rückgängig machen.`, "Löschen", true)) { try { for (const d of w) await endgueltigLoeschen(d); } catch (x) { melden(x.message); } markiert.clear(); zeichnen(); } }, "knopf knopf-gefahr")]
        : [app.darf() && knopf("Zuordnen", () => sammeln(w)), knopf("Exportieren", () => exportieren(w)), app.darf() && knopf("Löschen", async () => { const jetzt = new Date().toISOString(); for (const d of w) await app.sichern("dokumente", d.id, { geloescht_am: jetzt }); markiert.clear(); zeichnen(); melden(`${mz(w.length, "Dokument", "Dokumente")} im Papierkorb`, { text: "Rückgängig", tun: async () => { for (const d of w) await app.sichern("dokumente", d.id, { geloescht_am: null }); zeichnen(); } }); })],
      h("button", { class: "knopf-icon", "aria-label": "Auswahl aufheben", onclick: () => { markiert.clear(); zeichnen(); } }, icon("zu"))));
  }

  // Leere Felder bleiben unverändert
  async function sammeln(w) {
    const neu = {}, zu = {};
    const ort = h("input", { placeholder: "unverändert" });
    const ok = await dialog(`${mz(w.length, "Dokument", "Dokumente")} zuordnen`, h("div", { class: "formular" },
      S.personen.length > 0 && gruppe("Personen", chipsMehrere(S.personen, w.map((d) => d.personen), (x) => { zu.personen = x; }), { hilfe: "Jede Person einzeln an- oder abwählen. Wen du nicht antippst, der bleibt unverändert." }),
      S.immobilien.length > 0 && gruppe("Immobilien", chipsMehrere(S.immobilien, w.map((d) => d.immobilien), (x) => { zu.immobilien = x; })),
      feld("Kategorie", wahl([["", "unverändert"], ...S.haushalt.kategorien], "", (x) => { neu.kategorie = x; })),
      feld("Vertrag", wahl([["", "unverändert"], ...S.vertraege.map((x) => [x.id, `${x.name} (${x.anbieter})`])], "", (x) => { neu.vertrag_id = x; })),
      feld("Für die Steuern", wahl([["", "unverändert"], ...steuerWahl(), ["0", steuerText()]], "", (x) => { neu.steuerjahr = x; })),
      feld("Original liegt", ort)), [{ text: "Übernehmen", art: "knopf knopf-haupt", wert: true }]);
    if (!ok) return;
    if (ort.value.trim()) neu.original_ort = ort.value.trim();
    const werte = Object.fromEntries(Object.entries(neu).filter(([, x]) => x).map(([k, x]) => [k, k === "steuerjahr" ? Number(x) || null : x]));
    if (!Object.keys(werte).length && !Object.keys(zu).length) return;
    let n = 0;
    // Zuordnung je Dokument: angetippte dazu oder weg, der Rest wie bisher
    const mit = (d) => Object.fromEntries(Object.entries(zu).map(([k, x]) => [k, S[k].filter((z) => x[z.id] ?? d[k].includes(z.id)).map((z) => z.id)]));
    let blieb = 0; // wem damit die letzte Zuordnung fehlte
    for (const d of w) {
      let z = mit(d);
      if ((zugeordnet(d) && !zugeordnet({ ...d, ...z })) || !darfSehen(app.ich(), { ...d, ...z })) { z = {}; blieb++; }
      if (!Object.keys({ ...werte, ...z }).length) continue;
      if (await app.sichern("dokumente", d.id, { ...werte, ...z })) n++;
    }
    markiert.clear(); zeichnen(); melden(`${mz(n, "Dokument", "Dokumente")} geändert.${blieb ? ` Bei ${blieb} blieb die Zuordnung, denn jedes Dokument braucht eine Person oder Immobilie${app.alles() ? "" : ", die für dich freigegeben ist"}.` : ""}`);
  }
  const exportieren = (l) => alsZip(app, l, "Dossier-Export");
  async function spaltenWahl() {
    const an = new Set(sichtbar);
    await dialog("Spalten", h("div", { class: "haken-liste" }, def.filter((s) => !s.fest).map((s) => h("label", {}, h("input", { type: "checkbox", checked: an.has(s.k), onchange: (e) => { e.target.checked ? an.add(s.k) : an.delete(s.k); sichtbar = [...an]; merke("dossier-spalten", sichtbar); zeichnen(); } }), s.n))),
      app.darf() && app.alles() ? [{ text: "Eigene Spalte anlegen", tun: () => { location.hash = "#/einstellungen/spalten"; } }] : []);
  }

  if (q) {
    leeren(tab, h("p", { class: "denkt" }, "Wird gesucht"));
    app.daten.suchen(q).then((r) => { treffer = r; zeichnen(); }).catch((x) => leeren(tab, h("p", { class: "fehler" }, x.message)));
  } else zeichnen();
  el.auffrischen = () => { if (!markiert.size) zeichnen(); };
  return el;
}
