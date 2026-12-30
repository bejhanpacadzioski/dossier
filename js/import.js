// Vom Scan zum abgelegten Dokument: trennen, speichern, auslesen, Text abschreiben
import * as pdf from "./pdf.js";
import { heute } from "./hilf.js";
import { verknuepfen } from "./teile.js";

const FENSTER = 40;               // Seiten pro Trenn-Anfrage
const FENSTER_BYTES = 18e6;
const ABSCHRIFT = 10;             // Seiten pro Text-Anfrage

// Höchstens n Aufgaben gleichzeitig
function schlange(n) {
  let aktiv = 0; const warten = [];
  const naechste = () => { if (aktiv < n && warten.length) { aktiv++; const [f, ok, nein] = warten.shift(); f().then(ok, nein).finally(() => { aktiv--; naechste(); }); } };
  return (f) => new Promise((ok, nein) => { warten.push([f, ok, nein]); naechste(); });
}
const kiSchlange = schlange(3);

export const lauf = { auftraege: [], hoerer: new Set() };
const sagen = () => lauf.hoerer.forEach((f) => f());
export const laeuft = () => lauf.auftraege.some((a) => a.zustand === "laeuft");

export async function vorbereiten(dateien) {
  const pdfs = dateien.filter((d) => d.type === "application/pdf" || /\.pdf$/i.test(d.name));
  const bilder = dateien.filter((d) => !pdfs.includes(d));
  const teile = [];
  for (const d of pdfs) {
    const bytes = new Uint8Array(await d.arrayBuffer());
    teile.push({ name: d.name, bytes, seiten: (await pdf.laden(bytes)).getPageCount() });
  }
  if (bilder.length) {
    const bytes = await pdf.ausBildern(bilder);
    teile.push({ name: bilder.length === 1 ? bilder[0].name : `${bilder.length} Fotos vom ${heute()}`, bytes, seiten: bilder.length, fotos: true });
  }
  return teile;
}

// opt: { trennen, original_ort, sichtbarkeit }
export function starten(app, teil, opt) {
  const a = { id: crypto.randomUUID(), name: teil.name, seiten: teil.seiten, seite: 0, dokumente: [], zustand: "laeuft", text: "Wird vorbereitet", fehler: "", teil, opt };
  lauf.auftraege.unshift(a);
  sagen();
  arbeiten(app, a).catch((f) => { console.error(f); a.zustand = "fehler"; a.fehler = f.message; }).finally(sagen);
  return a;
}
export function nochmals(app, a) {
  a.zustand = "laeuft"; a.fehler = ""; sagen();
  arbeiten(app, a).catch((f) => { a.zustand = "fehler"; a.fehler = f.message; }).finally(sagen);
}

async function arbeiten(app, a) {
  const { daten } = app, { bytes } = a.teil;
  const wach = await navigator.wakeLock?.request("screen").catch(() => null);
  try {
    const quelle = await pdf.laden(bytes), n = quelle.getPageCount();
    const sha = await pdf.pruefsumme(bytes);
    let eintrag = await daten.importFinden(sha);
    if (eintrag?.fertig) {
      if (!a.trotzdem) { a.zustand = "doppelt"; a.text = ""; return; }
      eintrag = await daten.aendern("importe", eintrag.id, { fertig: false, naechste_seite: 1 });
    }
    eintrag ??= await daten.einfuegen("importe", { dateiname: a.name, sha256: sha, seiten: n });
    const auslesen = [];
    const ablegen = async (seiten, sicher = true, leer = 0) => {
      const d = await dokumentAnlegen(app, await pdf.auszug(quelle, seiten), {
        herkunft: a.name, original_ort: a.opt.original_ort || "", sichtbarkeit: a.opt.sichtbarkeit || "familie", seiten: seiten.length,
      });
      a.dokumente.push(d.id); sagen();
      auslesen.push(dokumentAuslesen(app, d.id, sicher ? [] : ["seiten"], leer).catch(() => {}).finally(sagen));
    };
    const merken = (seite) => daten.aendern("importe", eintrag.id, { naechste_seite: seite });

    let pos = eintrag.naechste_seite;
    a.fortgesetzt = pos > 1 ? pos : 0;
    if (!a.opt.trennen || n === 1) {
      if (pos <= n) { await ablegen(Array.from({ length: n }, (_, i) => i + 1)); await merken(n + 1); }
      pos = n + 1;
    }
    let offen = null; // Dokument, das über das Ende eines Fensters hinausgeht
    while (pos <= n) {
      a.seite = pos - 1;
      a.text = "Dokumente werden getrennt"; sagen();
      let ende = Math.min(pos + FENSTER - 1, n), teil;
      const reihe = (von, bis) => Array.from({ length: bis - von + 1 }, (_, i) => von + i);
      for (;;) {
        teil = await pdf.auszug(quelle, reihe(pos, ende));
        if (teil.length <= FENSTER_BYTES || ende === pos) break;
        ende = pos + Math.max(0, Math.floor((ende - pos + 1) * Math.min(0.85, FENSTER_BYTES / teil.length)) - 1);
      }
      const pfad = `${app.S.haushalt.id}/eingang/${app.S.ich.id}/${crypto.randomUUID()}.pdf`;
      await daten.dateiSpeichern(pfad, teil);
      let r;
      try {
        r = await kiSchlange(() => daten.ki("grenzen", { pfad, seiten: ende - pos + 1, vorher: offen ? { stichwort: offen.stichwort, seiten: offen.seiten.length } : null }));
      } finally { daten.dateienLoeschen([pfad]).catch(() => {}); }
      const doks = r.dokumente.map((d) => ({ ...d, beginn: d.beginn + pos - 1, seiten: d.seiten.map((s) => s + pos - 1) }));
      a.leer = (a.leer || 0) + r.leer.length;

      if (doks[0]?.fortsetzung && offen) { const f = doks.shift(); offen.seiten.push(...f.seiten); offen.leer += f.leer; }
      if (offen && (doks.length || ende === n)) { await ablegen(offen.seiten, offen.sicher, offen.leer); offen = null; await merken(doks[0]?.beginn ?? n + 1); }
      let weiter = ende + 1;
      if (ende < n && doks.length) {
        // Das letzte Dokument könnte weitergehen: allein im Fenster -> offen halten, sonst nächstes Fenster dort beginnen
        const letztes = doks.pop();
        if (doks.length || letztes.beginn > pos) weiter = letztes.beginn;
        else offen = letztes;
      }
      // Nach jedem Dokument den Stand merken, damit nach einem Abbruch nichts doppelt abgelegt wird
      for (const [i, d] of doks.entries()) { await ablegen(d.seiten, d.sicher, d.leer); await merken(doks[i + 1]?.beginn ?? weiter); }
      pos = weiter;
      await merken(offen ? offen.beginn : pos);
    }
    a.seite = n;
    a.text = "Dokumente werden ausgelesen"; sagen();
    await Promise.all(auslesen);
    await daten.aendern("importe", eintrag.id, { fertig: true, naechste_seite: n + 1 });
    a.zustand = "fertig"; a.text = ""; a.teil = { name: a.name };
  } finally { wach?.release().catch(() => {}); }
}

export async function dokumentAnlegen(app, bytes, werte) {
  const d = await app.daten.einfuegen("dokumente", { ...werte, status: "analyse", bytes: bytes.length });
  try { await app.daten.dateiSpeichern(d.datei_pfad, bytes); }
  catch (f) { await app.daten.loeschen("dokumente", d.id).catch(() => {}); throw f; }
  app.uebernehmen("dokumente", d);
  return d;
}

// leer: Anzahl leerer Seiten, die beim Trennen aus dem Dokument entfernt wurden
export async function dokumentAuslesen(app, id, unsicher = [], leer = 0) {
  const { daten } = app;
  const d0 = app.S.dokumente.find((d) => d.id === id);
  if (d0.status !== "analyse") app.uebernehmen("dokumente", await daten.aendern("dokumente", id, { status: "analyse" }));
  const text = textHolen(app, id).catch((f) => console.warn("Text", f));
  try {
    await kiSchlange(() => daten.ki("analyse", { dokument_id: id, leer }));
    await text;
    let d = await daten.holen("dokumente", id);
    if (unsicher.length) d = await daten.aendern("dokumente", id, { unsicher: [...new Set([...d.unsicher, ...unsicher])] });
    app.uebernehmen("dokumente", d);
    await verknuepfen(app, id).catch((f) => console.warn("Verknüpfen", f));
    app.fristenErsetzen(id, await daten.fristenZu(id));
  } catch (f) {
    await text;
    app.uebernehmen("dokumente", await daten.aendern("dokumente", id, { status: "fehler", hinweis: f.message }).catch(() => ({ ...d0, status: "fehler", hinweis: f.message })));
    throw f;
  }
}

// Zuerst den Text des Scanners nehmen, sonst schreibt die KI die Seiten ab
export async function textHolen(app, id) {
  const { daten } = app, d = app.S.dokumente.find((x) => x.id === id);
  const seiten = await pdf.textebene(await daten.dateiLaden(d.datei_pfad)).catch(() => []);
  const brauchbar = seiten.length && seiten.filter((s) => s.length > 60).length >= seiten.length * 0.7;
  if (brauchbar) { await daten.aendern("dokumente", id, { volltext: seiten.join("\n\n") }); return; }
  for (let von = 1; von <= d.seiten; von += ABSCHRIFT) {
    await kiSchlange(() => daten.ki("abschrift", { dokument_id: id, von, bis: Math.min(von + ABSCHRIFT - 1, d.seiten) }));
  }
}

// Datei eines Dokuments nach einer Seitenänderung ersetzen
export async function dateiErsetzen(app, d, bytes) {
  await app.daten.dateiSpeichern(d.datei_pfad, bytes, true);
  const seiten = (await pdf.laden(bytes)).getPageCount();
  const neu = await app.daten.aendern("dokumente", d.id, { bytes: bytes.length, seiten });
  app.uebernehmen("dokumente", neu);
  return neu;
}
