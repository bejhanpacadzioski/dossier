// Ein Dokument ansehen, prüfen und bearbeiten. Jede Änderung wird sofort gespeichert.
import { h, icon, leeren, datum, geld, zahl, liesZahl, mb, mz, melden, dialog, fragen, dateiname, speichern, heute } from "./hilf.js";
import * as pdf from "./pdf.js";
import { dokumentAnlegen, dokumentAuslesen, dateiErsetzen } from "./import.js";
import { TYPEN, ART, INTERVALL, chips, feld, gruppe, wahl, leer, dokZeile, steuerText, steuerWahl, kuendigung, zugeordnet, darfSehen } from "./app.js";
import { fristZeile } from "./uebersicht.js";
import { gegenstueck, reihenfolge, beideGezaehlt, bleibend, grund, blattText, fehltText, zusammenfuegen, trennenLassen } from "./teile.js";

const kennung = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function moeglicheDuplikate(S, d) {
  if (!d.absender || !d.datum) return [];
  return S.dokumente.filter((x) => x.id !== d.id && !x.geloescht_am && x.status !== "analyse" && x.datum === d.datum && kennung(x.absender) === kennung(d.absender) && x.typ === d.typ
    && ((d.betrag !== null && Number(x.betrag) === Number(d.betrag) && kennung(x.nummer) === kennung(d.nummer)) || (d.betrag === null && kennung(x.titel) === kennung(d.titel) && x.personen.join() === d.personen.join())));
}

export function dokument(app, [id]) {
  const { S, daten } = app;
  let d = S.dokumente.find((x) => x.id === id);
  if (!d) return leer("Dieses Dokument gibt es nicht", "Es wurde gelöscht, oder du hast keinen Zugriff.", h("a", { class: "knopf", href: "#/dokumente" }, "Zu den Dokumenten"));
  const aus = !app.darf(), pruefen = d.status !== "abgelegt", unsicher = new Set(pruefen ? d.unsicher : []);
  const warte = app.zuPruefen();
  const setze = async (w) => {
    const z = await app.sichern("dokumente", d.id, w);
    if (z) { d = z; seherZeigen(); stand.textContent = "Gespeichert"; clearTimeout(stand._t); stand._t = setTimeout(() => { stand.textContent = ""; }, 1800); }
    return z;
  };
  const stand = h("span", { class: "leise stand", role: "status" });
  // Wer das Dokument mit der heutigen Zuordnung sieht
  const seher = h("p", { class: "leise klein" });
  const seherZeigen = () => {
    if (S.mitglieder.length < 2) return;
    const l = S.mitglieder.filter((m) => darfSehen(m, d)).map((m) => (m.user_id === S.ich.id ? "dich" : m.name || m.email));
    seher.textContent = `Sichtbar ${l.length === 1 ? "nur " : ""}für ${l.join(", ").replace(/, ([^,]*)$/, " und $1")}.`;
  };
  seherZeigen();
  const nurLesen = aus || d.status === "analyse";
  const eing = (k, eig = {}) => h("input", { value: d[k] ?? "", disabled: nurLesen, ...eig, onchange: (e) => setze({ [k]: e.target.value.trim() }) });

  // ------------------------------------------------------------ Datei
  let bytes;
  const rahmen = h("div", { class: "akte-pdf" }, h("p", { class: "leise" }, "Dokument wird geladen"));
  const dateiZeigen = async () => {
    try {
      bytes = new Uint8Array(await daten.dateiLaden(d.datei_pfad));
      const w = !nurLesen && {
        drehen: async (n) => { await ersetzen(await pdf.drehen(bytes, n)); },
        entfernen: async (n) => { if (await fragen("Seite entfernen?", `Seite ${n} wird aus dem Dokument gelöscht.`, "Entfernen", true)) await ersetzen(await pdf.auszug(await pdf.laden(bytes), Array.from({ length: d.seiten }, (_, i) => i + 1).filter((s) => s !== n))); },
        trennen: async (n) => {
          if (!(await fragen("Hier trennen?", `Ab Seite ${n} entsteht ein eigenes Dokument. Beide Teile werden neu ausgelesen.`, "Trennen"))) return;
          try {
            const q = await pdf.laden(bytes), alle = Array.from({ length: d.seiten }, (_, i) => i + 1);
            const teil2 = await pdf.auszug(q, alle.slice(n - 1)), teil1 = await pdf.auszug(q, alle.slice(0, n - 1));
            const neu = await dokumentAnlegen(app, teil2, { herkunft: d.herkunft, original_ort: d.original_ort, sichtbarkeit: d.sichtbarkeit, seiten: d.seiten - n + 1 });
            await dateiErsetzen(app, d, teil1);
            dokumentAuslesen(app, d.id).catch(() => {}); dokumentAuslesen(app, neu.id).catch(() => {});
            melden("Getrennt. Beide Teile werden ausgelesen."); app.zeichnen();
          } catch (f) { melden(f.message); }
        },
      };
      leeren(rahmen, pdf.betrachter(bytes, w || null));
    } catch (f) { leeren(rahmen, h("p", { class: "fehler" }, f.message)); }
  };
  const ersetzen = async (neu) => { try { d = await dateiErsetzen(app, d, neu); await dateiZeigen(); } catch (f) { melden(f.message); } };

  // ------------------------------------------------------------ Aktionen
  const herunterladen = () => { if (bytes) { speichern(new Blob([bytes], { type: "application/pdf" }), dateiname(d)); daten.downloadMerken([d.id], "pdf"); } };
  const teilen = async () => {
    const datei = new File([bytes], dateiname(d), { type: "application/pdf" });
    if (navigator.canShare?.({ files: [datei] })) await navigator.share({ files: [datei], title: d.titel }).then(() => daten.downloadMerken([d.id], "pdf"), () => {}); else herunterladen();
  };
  const loeschen = async () => {
    const naechstes = pruefen;
    if (!(await setze({ geloescht_am: new Date().toISOString() }))) return;
    const alt = d.id;
    melden("Im Papierkorb", { text: "Rückgängig", tun: async () => { await app.sichern("dokumente", alt, { geloescht_am: null }); app.gehe(`#/dokument/${alt}`); } });
    app.gehe(naechstes && app.zuPruefen().length ? "#/pruefen" : "#/dokumente");
  };
  const neuLesen = () => { dokumentAuslesen(app, d.id).catch((f) => melden(f.message)); app.zeichnen(); };
  // Fügt zwei Dokumente zusammen und zeigt danach das gemeinsame
  const fuegen = async (erst, zweit, knopf) => {
    if (erst.sichtbarkeit !== zweit.sichtbarkeit && !(await fragen("Sichtbarkeit", `Ein Teil ist nur für dich sichtbar. Das gemeinsame Dokument ist danach ${bleibend(erst, zweit).sichtbarkeit === "privat" ? "nur für dich" : "für die ganze Familie"} sichtbar.`, "Zusammenfügen"))) return;
    if (knopf) { knopf.disabled = true; knopf.textContent = "Wird zusammengefügt"; }
    try {
      const z = await zusammenfuegen(app, erst, zweit);
      melden(`Zusammengefügt zu ${mz(z.seiten, "Seite", "Seiten")}. Das einzelne Blatt liegt im Papierkorb.`);
      if (z.id === d.id) app.zeichnen(); else app.gehe(`#/dokument/${z.id}`);
    } catch (f) { melden(f.message); if (knopf) { knopf.disabled = false; knopf.textContent = "Zusammenfügen"; } }
  };
  const verbinden = async () => {
    const andere = app.aktive().filter((x) => x.id !== d.id && x.status !== "analyse").sort((a, b) => (b.herkunft === d.herkunft) - (a.herkunft === d.herkunft) || (a.erstellt_am < b.erstellt_am ? 1 : -1)).slice(0, 25);
    const wert = await dialog("Welches Dokument anhängen?", (zu) => h("div", {}, h("p", { class: "leise" }, "Seine Seiten kommen ans Ende. Danach gibt es nur noch ein gemeinsames Dokument."), h("div", { class: "liste" }, andere.map((x) => h("button", { class: "dok-zeile", onclick: () => zu(x) }, h("span", { class: "dok-titel" }, x.titel), h("span", { class: "dok-neben" }, [x.absender, datum(x.datum), mz(x.seiten, "Seite", "Seiten")].filter(Boolean).join(", ")))))));
    if (wert) await fuegen(d, wert);
  };

  // ------------------------------------------------------------ Vertrag
  let anlegen = !!d.vertrag_vorschlag;
  const vertragBlock = h("div", {});
  const vertragZeichnen = () => {
    const v = S.vertraege.find((x) => x.id === d.vertrag_id), s = d.vertrag_vorschlag;
    const abweichung = v && d.betrag && v.betrag && ["Rechnung", "Police"].includes(d.typ) && Number(d.betrag) !== Number(v.betrag) && d.betrag / v.betrag > 0.6 && d.betrag / v.betrag < 1.7
      && !S.dokumente.some((x) => x.vertrag_id === v.id && !x.geloescht_am && x.id !== d.id && x.datum > d.datum && x.betrag);
    leeren(vertragBlock,
      feld("Vertrag", wahl([["", "Keiner"], ...S.vertraege.slice().sort((a, b) => a.name.localeCompare(b.name, "de")).map((x) => [x.id, `${x.name}${x.anbieter ? ` (${x.anbieter})` : ""}`])], d.vertrag_id, async (x) => { await setze({ vertrag_id: x || null, ...(x ? { vertrag_vorschlag: null } : {}) }); vertragZeichnen(); }, { disabled: nurLesen }), { unsicher: unsicher.has("vertrag") }),
      v && h("p", { class: "neben" }, h("a", { href: `#/vertrag/${v.id}` }, "Vertrag öffnen"), kuendigung(v) && `, kündbar bis ${datum(kuendigung(v).bis)}`),
      abweichung && !aus && h("div", { class: "vorschlag" }, h("p", {}, `Im Vertrag stehen ${geld(v.betrag, v.waehrung)}, hier ${geld(d.betrag, d.waehrung)}.`), h("button", { class: "knopf", onclick: async () => { await app.sichern("vertraege", v.id, { betrag: d.betrag }); vertragZeichnen(); melden("Vertrag angepasst"); } }, "Vertrag anpassen")),
      s && !v && h("div", { class: "vorschlag" }, h("label", { class: "haken-zeile" }, h("input", { type: "checkbox", checked: anlegen, disabled: nurLesen, onchange: (e) => { anlegen = e.target.checked; } }), h("span", {}, h("b", {}, `${ART[s.art]} «${s.name}» neu erfassen`), h("small", {}, [s.anbieter, s.betrag && `${geld(s.betrag, s.waehrung)} ${INTERVALL[s.intervall]}`, s.ende && `bis ${datum(s.ende)}`, s.kuendigungsfrist_monate !== null && `Kündigungsfrist ${mz(s.kuendigungsfrist_monate, "Monat", "Monate")}`].filter(Boolean).join(", ")))),
        !pruefen && !aus && h("button", { class: "knopf", onclick: async () => { await vertragAnlegen(); vertragZeichnen(); } }, "Erfassen")));
  };
  async function vertragAnlegen() {
    const s = d.vertrag_vorschlag;
    const gleich = S.vertraege.find((x) => (s.nummer && kennung(x.nummer) === kennung(s.nummer)) || (kennung(x.name) === kennung(s.name) && kennung(x.anbieter) === kennung(s.anbieter) && x.personen.join() === d.personen.join() && x.immobilien.join() === d.immobilien.join()));
    const v = gleich ?? await app.neu("vertraege", { ...s, personen: d.personen, immobilien: d.immobilien, sichtbarkeit: d.sichtbarkeit });
    await setze({ vertrag_id: v.id, vertrag_vorschlag: null });
  }

  // Mindestens eine Person oder Immobilie: vor dem Ablegen nötig, danach nicht mehr ganz wegnehmbar
  const pflicht = h("p", { class: "fehler", role: "alert", hidden: true }, S.personen.length + S.immobilien.length ? "Wähle mindestens eine Person oder eine Immobilie, der das Dokument gehört." : ["Erfasse zuerst eine Person oder Immobilie in den ", h("a", { href: "#/einstellungen/familie" }, "Einstellungen"), "."]);
  const auswahl = { personen: d.personen, immobilien: d.immobilien };
  const zuordnen = (w) => {
    const neu = { ...auswahl, ...w };
    if (!pruefen && !zugeordnet(neu)) { melden("Jedes Dokument braucht mindestens eine Person oder Immobilie. Wähle zuerst die neue aus."); return false; }
    if (!darfSehen(app.ich(), { ...d, ...neu })) { melden("Damit würdest du das Dokument selbst nicht mehr sehen. Lass mindestens eine Person oder Immobilie, die für dich freigegeben ist."); return false; }
    Object.assign(auswahl, w); if (zugeordnet(auswahl)) pflicht.hidden = true;
    return setze(w);
  };

  const ablegen = async (e) => {
    if (!zugeordnet(auswahl)) {
      pflicht.hidden = false; pflicht.scrollIntoView({ block: "center", behavior: "smooth" });
      formular.querySelector(".chip")?.focus({ preventScroll: true });
      return;
    }
    const b = e.currentTarget; b.disabled = true;
    try {
      if (d.vertrag_vorschlag && !d.vertrag_id && anlegen) await vertragAnlegen();
      const war = d.titel;
      if (!(await setze({ status: "abgelegt", unsicher: [], vertrag_vorschlag: null }))) return;
      if (app.zuPruefen().length) { melden(`«${war}» abgelegt`); app.gehe("#/pruefen"); }
      else { melden("Alles geprüft und abgelegt"); app.gehe("#/"); }
    } catch (f) { melden(f.message); } finally { b.disabled = false; }
  };

  // ------------------------------------------------------------ Fristen
  const fristBlock = h("div", {});
  const fristenZeichnen = () => {
    const l = S.fristen.filter((f) => f.dokument_id === d.id).sort((a, b) => (a.datum < b.datum ? -1 : 1));
    leeren(fristBlock, h("h2", {}, "Fristen"), l.length > 0 && h("ul", { class: "liste" }, l.map((f) => { const z = fristZeile(app, { ...f, dokument_id: null, frist: f }, async () => { await app.sichern("fristen", f.id, { erledigt_am: f.erledigt_am ? null : new Date().toISOString() }); fristenZeichnen(); });
      if (!aus) z.append(h("button", { class: "knopf-icon", "aria-label": "Frist löschen", onclick: async () => { try { await daten.loeschen("fristen", f.id); app.entfernen("fristen", f.id); fristenZeichnen(); } catch (x) { melden(x.message); } } }, icon("korb"))); return z; })),
      !aus && h("button", { class: "knopf-text", onclick: async () => { if (await fristDialog(app, { dokument_id: d.id })) fristenZeichnen(); } }, icon("plus"), "Frist hinzufügen"));
  };

  // ------------------------------------------------------------ Eigene Spalten
  const extra = (s) => {
    const w = d.extras?.[s.schluessel], setzeX = (x) => { const e = { ...d.extras }; if (x === null || x === "") delete e[s.schluessel]; else e[s.schluessel] = x; return setze({ extras: e }); };
    if (s.typ === "auswahl") return feld(s.name, wahl(["", ...s.optionen], w ?? "", setzeX, { disabled: nurLesen }));
    if (s.typ === "janein") return feld(s.name, wahl([["", "–"], ["ja", "Ja"], ["nein", "Nein"]], w === undefined ? "" : w ? "ja" : "nein", (x) => setzeX(x === "" ? null : x === "ja"), { disabled: nurLesen }));
    return feld(s.name, h("input", { type: s.typ === "datum" ? "date" : "text", inputmode: s.typ === "zahl" ? "decimal" : null, value: w ?? "", disabled: nurLesen, onchange: (e) => setzeX(s.typ === "zahl" ? liesZahl(e.target.value) : e.target.value.trim()) }));
  };

  // Valutadatum der Zahlung: erledigt gleich die offene Zahlungsfrist dieses Dokuments
  const zahlbar = () => !!d.bezahlt_am || ["Rechnung", "Mahnung", "Bescheid", "Kontoauszug"].includes(d.typ);
  const bezahlt = async (tag) => {
    if (tag && tag < "1950") return; // Jahr wird noch getippt
    if (!(await setze({ bezahlt_am: tag || null })) || !tag) return;
    const offen = S.fristen.filter((f) => f.dokument_id === d.id && f.art === "zahlung" && !f.erledigt_am);
    for (const f of offen) await app.sichern("fristen", f.id, { erledigt_am: new Date().toISOString() });
    if (offen.length) { fristenZeichnen(); melden("Bezahlt, Zahlungsfrist erledigt"); }
  };
  const valuta = h("div", { class: "paar", hidden: !zahlbar() }, feld("Bezahlt am (Valuta)", h("input", { type: "date", value: d.bezahlt_am ?? "", disabled: nurLesen, onchange: (e) => bezahlt(e.target.value) }), { unsicher: unsicher.has("bezahlt_am") }));

  // Seiten, die in einem anderen Upload liegen
  const partner = d.geloescht_am || d.status === "analyse" ? null : gegenstueck(S, d);
  let folge = partner && reihenfolge(d, partner);
  const folgeText = h("span", {});
  const folgeZeigen = () => { folgeText.textContent = `Reihenfolge: ${folge.map((x) => blattText(x) || (x.id === d.id ? "dieses Dokument" : `«${x.titel}»`)).join(", dann ")}`; };
  if (partner) folgeZeigen();
  const teilBanner = partner
    ? h("div", { class: "banner" }, h("div", {}, h("p", {}, "Gehört wohl zu ", h("a", { href: `#/dokument/${partner.id}` }, partner.titel), [partner.absender, partner.datum && datum(partner.datum), blattText(partner)].filter(Boolean).map((t) => `, ${t}`).join("")),
        !beideGezaehlt(d, partner) && grund(d, partner) && h("p", { class: "klein" }, grund(d, partner)),
        h("p", { class: "klein" }, folgeText, !aus && !beideGezaehlt(d, partner) && [" ", h("button", { class: "knopf-text", onclick: () => { folge.reverse(); folgeZeigen(); } }, "Tauschen")])),
      !aus && h("div", { class: "reihe" }, h("button", { class: "knopf knopf-haupt", onclick: (e) => fuegen(...folge, e.currentTarget) }, "Zusammenfügen"),
        h("button", { class: "knopf-text", onclick: async () => { if (await trennenLassen(app, d, partner)) app.zeichnen(); } }, "Gehört nicht zusammen")))
    : d.unvollstaendig && !d.geloescht_am && d.status !== "analyse" && h("div", { class: "banner gelb" }, h("div", {}, h("p", {}, fehltText(d)), h("p", { class: "klein" }, "Lade das fehlende Blatt hoch, dann schlägt dir die App das Zusammenfügen vor.")),
      !aus && h("button", { class: "knopf-text", onclick: async (e) => { const b = e.currentTarget.closest(".banner"); if (await setze({ unvollstaendig: false })) b.remove(); } }, "Ist vollständig"));

  const doppelt = moeglicheDuplikate(S, d);
  const nr = warte.findIndex((x) => x.id === d.id) + 1;
  const textBlock = h("details", { class: "volltext", ontoggle: async (e) => { if (e.target.open && !e.target.dataset.da) { e.target.dataset.da = 1; const p = e.target.querySelector("pre"); try { p.textContent = (await daten.volltext(d.id)) || "Kein Text erkannt."; } catch (f) { p.textContent = f.message; } } } }, h("summary", {}, "Erkannter Text"), h("pre", {}));

  const formular = h("div", { class: "akte-felder" },
    d.geloescht_am && h("div", { class: "banner" }, h("p", {}, "Dieses Dokument liegt im Papierkorb."), !aus && h("button", { class: "knopf", onclick: async () => { await setze({ geloescht_am: null }); app.zeichnen(); } }, "Wiederherstellen")),
    d.status === "analyse" && h("div", { class: "banner" }, h("p", {}, "Dieses Dokument wird gerade ausgelesen."), !aus && h("button", { class: "knopf-text", onclick: neuLesen }, "Neu starten")),
    d.status === "fehler" && h("div", { class: "banner rot" }, h("p", {}, d.hinweis || "Das Auslesen hat nicht geklappt."), !aus && h("button", { class: "knopf", onclick: neuLesen }, "Nochmals auslesen")),
    d.status !== "fehler" && d.hinweis && h("div", { class: "banner gelb" }, h("p", {}, d.hinweis), !aus && h("button", { class: "knopf-text", onclick: async (e) => { const b = e.currentTarget.closest(".banner"); if (await setze({ hinweis: "" })) b.remove(); } }, "Ausblenden")),
    unsicher.has("seiten") && h("div", { class: "banner gelb" }, h("p", {}, "Prüfe, ob alle Seiten zusammengehören. Mit der Schere über einer Seite trennst du das Dokument.")),
    teilBanner,
    doppelt.length > 0 && h("div", { class: "banner gelb" }, h("div", {}, h("p", {}, "Das könnte doppelt sein:"), doppelt.map((x) => h("p", {}, h("a", { href: `#/dokument/${x.id}` }, x.titel), `, abgelegt am ${datum(x.erstellt_am.slice(0, 10))}`)))),
    feld("Titel", eing("titel", { class: "titel-eingabe" }), { unsicher: unsicher.has("titel") }),
    h("div", { class: "paar" }, feld("Absender", eing("absender", { list: "absender-liste" }), { unsicher: unsicher.has("absender") }), feld("Datum", h("input", { type: "date", value: d.datum ?? "", disabled: nurLesen, onchange: (e) => setze({ datum: e.target.value || null }) }), { unsicher: unsicher.has("datum") })),
    h("datalist", { id: "absender-liste" }, [...new Set(S.dokumente.map((x) => x.absender).filter(Boolean))].sort().map((x) => h("option", { value: x }))),
    S.personen.length > 0 && gruppe("Personen (mehrere möglich)", chips(S.personen, d.personen, (x) => zuordnen({ personen: x }), nurLesen), { unsicher: unsicher.has("personen") }),
    S.immobilien.length > 0 && gruppe("Immobilien (mehrere möglich)", chips(S.immobilien, d.immobilien, (x) => zuordnen({ immobilien: x }), nurLesen), { unsicher: unsicher.has("immobilien") }),
    pflicht,
    h("div", { class: "paar" }, feld("Typ", wahl(["", ...TYPEN], d.typ, async (x) => { await setze({ typ: x }); valuta.hidden = !zahlbar(); }, { disabled: nurLesen }), { unsicher: unsicher.has("typ") }),
      feld("Kategorie", wahl([...new Set(["", ...S.haushalt.kategorien, d.kategorie])], d.kategorie, (x) => setze({ kategorie: x }), { disabled: nurLesen }), { unsicher: unsicher.has("kategorie") })),
    h("div", { class: "paar" }, feld(`Betrag in ${d.waehrung || "CHF"}`, h("input", { inputmode: "decimal", value: d.betrag === null ? "" : zahl(Number(d.betrag)), disabled: nurLesen, onchange: (e) => { const n = liesZahl(e.target.value); if (n === null && e.target.value.trim()) return melden("Bitte eine Zahl eingeben."); setze({ betrag: n }); } }), { unsicher: unsicher.has("betrag") }),
      feld("Nummer", eing("nummer"), { unsicher: unsicher.has("nummer") })),
    valuta,
    vertragBlock,
    feld("Zusammenfassung", h("textarea", { rows: 3, disabled: nurLesen, onchange: (e) => setze({ zusammenfassung: e.target.value.trim() }) }, d.zusammenfassung)),
    S.spalten.length > 0 && h("div", { class: "paar" }, S.spalten.map(extra)),
    h("div", { class: "paar" }, feld("Für die Steuern", wahl([["", steuerText()], ...steuerWahl(d.steuerjahr)], d.steuerjahr ? String(d.steuerjahr) : "", (x) => setze({ steuerjahr: x ? Number(x) : null }), { disabled: nurLesen }), { unsicher: unsicher.has("steuerjahr") }),
      feld("Original liegt", eing("original_ort", { list: "ort-liste", placeholder: "z. B. Ordner 3" }))),
    h("datalist", { id: "ort-liste" }, [...new Set(S.dokumente.map((x) => x.original_ort).filter(Boolean))].map((x) => h("option", { value: x }))),
    h("label", { class: "haken-zeile" }, h("input", { type: "checkbox", checked: d.original_noetig, disabled: nurLesen, onchange: (e) => setze({ original_noetig: e.target.checked }) }), h("span", {}, "Papier aufbewahren", h("small", {}, "Bei Urkunden, Ausweisen und unterschriebenen Verträgen"))),
    d.erstellt_von === S.ich.id && h("label", { class: "haken-zeile" }, h("input", { type: "checkbox", checked: d.sichtbarkeit === "privat", disabled: nurLesen, onchange: (e) => setze({ sichtbarkeit: e.target.checked ? "privat" : "familie" }) }), h("span", {}, "Nur für mich sichtbar", h("small", {}, "Andere Konten sehen das Dokument nicht"))),
    seher,
    fristBlock,
    feld("Notiz", h("textarea", { rows: 2, disabled: nurLesen, onchange: (e) => setze({ notiz: e.target.value.trim() }) }, d.notiz)),
    textBlock,
    h("p", { class: "leise klein" }, `${mz(d.seiten, "Seite", "Seiten")}, ${mb(d.bytes)}${d.herkunft ? `, aus «${d.herkunft}»` : ""}`),
    h("div", { class: "akte-knoepfe" }, h("button", { class: "knopf", onclick: teilen }, "Teilen"), h("button", { class: "knopf", onclick: herunterladen }, icon("laden"), "PDF laden"),
      !aus && d.status !== "analyse" && [h("button", { class: "knopf", onclick: verbinden }, "Seiten anhängen"), h("button", { class: "knopf", onclick: async () => { if (pruefen || await fragen("Neu auslesen?", "Die KI überschreibt die Felder. Notiz, Ablageort und Sichtbarkeit bleiben.", "Neu auslesen")) neuLesen(); } }, "Neu auslesen"), h("button", { class: "knopf rot", onclick: loeschen }, icon("korb"), "Löschen")]));
  vertragZeichnen(); fristenZeichnen();

  const imStapel = location.hash.startsWith("#/pruefen");
  const el = h("div", { class: "akte" },
    h("div", { class: "akte-kopf" }, h("button", { class: "knopf-icon", "aria-label": "Zurück", onclick: () => (history.length > 1 ? history.back() : app.gehe("#/dokumente")) }, icon("zurueck")),
      h("h1", {}, imStapel ? "Prüfen" : d.titel), pruefen && nr > 0 && warte.length > 1 && h("span", { class: "leise" }, `${nr} von ${warte.length}`), stand,
      pruefen && !aus && d.status !== "analyse" && !d.geloescht_am && h("button", { class: "knopf knopf-haupt ablegen", onclick: ablegen }, icon("haken"), "Ablegen")),
    h("div", { class: "akte-koerper" }, rahmen, formular));
  if (nr > 0 && warte.length > 1) {
    const zu = (n) => app.gehe(`#/dokument/${warte[(n + warte.length) % warte.length].id}`);
    formular.append(h("div", { class: "blaettern" }, h("button", { class: "knopf-text", onclick: () => zu(nr - 2) }, icon("zurueck"), "Voriges"), h("button", { class: "knopf-text", onclick: () => zu(nr) }, "Nächstes", icon("weiter"))));
  }
  dateiZeigen();
  const anfang = d.status;
  el.auffrischen = () => { const x = S.dokumente.find((y) => y.id === id); if (!x || x.status !== anfang) { if (el.isConnected && !(x?.status === "abgelegt")) app.zeichnen(); } };
  return el;
}

export async function fristDialog(app, vorgabe = {}) {
  const t = h("input", { required: true, value: vorgabe.titel || "" }), dd = h("input", { type: "date", value: vorgabe.datum || "" });
  let art = vorgabe.art || "termin";
  return dialog("Frist hinzufügen", h("div", { class: "formular" }, feld("Was ist zu tun?", t), h("div", { class: "paar" }, feld("Bis wann?", dd), feld("Art", wahl([["zahlung", "Zahlung"], ["kuendigung", "Kündigung"], ["ablauf", "Ablauf"], ["termin", "Termin"]], art, (x) => { art = x; })))),
    [{ text: "Hinzufügen", art: "knopf knopf-haupt", tun: async () => { if (!t.value.trim() || !dd.value) { melden("Titel und Datum fehlen."); return false; } await app.neu("fristen", { ...vorgabe, titel: t.value.trim(), datum: dd.value, art }); return true; } }]);
}
