// Export als ZIP und Abgleich mit einem Ordner (z. B. im lokalen OneDrive)
import { h, dialog, melden, fehlerText, speichern, dateiname, dateiteil, heute, mz, zahl } from "./hilf.js";
import { spaltenDef } from "./dokumente.js";

// Personen/Lea/Versicherung/2026/2026-03-12_Nordwind_Police.pdf
export function pfade(S, liste) {
  const name = (z, i) => dateiteil(z.find((x) => x.id === i)?.name), belegt = new Set(), aus = new Map();
  for (const d of [...liste].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const ordner = d.immobilien.length ? ["Immobilien", d.immobilien.length > 1 ? "Mehrere" : name(S.immobilien, d.immobilien[0])] : d.personen.length === 1 ? ["Personen", name(S.personen, d.personen[0])] : d.personen.length ? ["Gemeinsam"] : ["Ohne Zuordnung"];
    const basis = [...ordner, dateiteil(d.kategorie) || "Sonstiges", (d.datum || "ohne Datum").slice(0, d.datum ? 4 : 10), dateiname(d)].join("/");
    let p = basis;
    for (let n = 2; belegt.has(p.toLowerCase()); n++) p = basis.replace(/\.pdf$/, `-${n}.pdf`);
    belegt.add(p.toLowerCase()); aus.set(d.id, p);
  }
  return aus;
}

function verzeichnis(S, liste, pf) {
  const sp = spaltenDef(S), z = (w) => { let t = String(w ?? ""); if (/^[=+\-@\t]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return "\ufeff" + [[...sp.map((s) => s.n), "Zusammenfassung", "Datei"], ...liste.map((d) => [...sp.map((s) => s.w(d)), d.zusammenfassung, pf.get(d.id)])].map((r) => r.map(z).join(";")).join("\r\n");
}

function fortschritt(titel) {
  const b = h("progress", { max: 1, value: 0 }), t = h("p", { class: "leise" }, "Dateien werden geholt");
  let ab = false, zu;
  dialog(titel, (z) => { zu = z; return h("div", {}, b, t); }, [{ text: "Abbrechen", tun: () => {} }]).then(() => { ab = true; });
  return { setze: (n, von) => { b.value = n / von; t.textContent = `${n} von ${von}`; }, abgebrochen: () => ab, zu };
}

export async function alsZip(app, liste, name) {
  if (!liste.length) return;
  const l = liste.filter((d) => d.status !== "analyse"), pf = pfade(app.S, l), f = fortschritt("Export"), teile = [], fehlt = [];
  try {
    let fehler, ok;
    const fertig = new Promise((x) => { ok = x; });
    const zip = new window.fflate.Zip((e, stueck, ende) => { if (e) fehler = e; else teile.push(stueck); if (ende || e) ok(); });
    const dazu = (pfad, bytes) => { const d = new window.fflate.ZipPassThrough(`${name}/${pfad}`); zip.add(d); d.push(bytes, true); };
    let n = 0;
    for (const d of l) {
      if (f.abgebrochen()) return;
      try { dazu(pf.get(d.id), new Uint8Array(await app.daten.dateiLaden(d.datei_pfad))); } catch { fehlt.push(d.titel); }
      f.setze(++n, l.length);
    }
    dazu("Verzeichnis.csv", new TextEncoder().encode(verzeichnis(app.S, l, pf)));
    zip.end(); await fertig;
    if (fehler) throw fehler;
    f.zu();
    speichern(new Blob(teile, { type: "application/zip" }), `${name}_${heute()}.zip`);
    app.daten.downloadMerken(l.map((d) => d.id), "zip");
    if (window.DOSSIER?.vorschau) return;
    melden(fehlt.length ? `${mz(fehlt.length, "Datei fehlt", "Dateien fehlen")} im Export: ${fehlt.slice(0, 3).join(", ")}` : `${mz(l.length, "Dokument", "Dokumente")} exportiert`);
  } catch (x) { f.zu(); melden(fehlerText(x)); }
}

// ---------------------------------------------------------------- Ordner-Abgleich
const speicher = (art, tun) => new Promise((ok, nein) => {
  const o = indexedDB.open("dossier", 1);
  o.onupgradeneeded = () => o.result.createObjectStore("werte");
  o.onerror = () => nein(o.error);
  o.onsuccess = () => { const t = o.result.transaction("werte", art), r = tun(t.objectStore("werte")); t.oncomplete = () => { ok(r?.result); o.result.close(); }; t.onerror = () => nein(t.error); };
});
export const ordnerMoeglich = () => "showDirectoryPicker" in window;
export const gemerkterOrdner = () => speicher("readonly", (s) => s.get("ordner")).catch(() => null);

async function unterordner(wurzel, teile) { let o = wurzel; for (const t of teile) o = await o.getDirectoryHandle(t, { create: true }); return o; }
async function schreiben(wurzel, pfad, inhalt) {
  const teile = pfad.split("/"), datei = await (await unterordner(wurzel, teile.slice(0, -1))).getFileHandle(teile.at(-1), { create: true }), w = await datei.createWritable();
  await w.write(inhalt); await w.close();
}

// Schreibt nur, was neu oder geändert ist. Verschobene Dateien wandern mit, gelöschte landen in «Entfernt».
export async function abgleichen(app, wurzel, melde = () => {}) {
  let stand = {};
  try { stand = JSON.parse(await (await (await wurzel.getFileHandle("dossier-stand.json")).getFile()).text()); } catch { /* erster Lauf */ }
  const l = app.aktive().filter((d) => d.status !== "analyse"), pf = pfade(app.S, l), neu = {}, geholt = []; let n = 0;
  const weg = async (pfad, retten) => {
    try {
      const teile = pfad.split("/"), o = await unterordner(wurzel, teile.slice(0, -1));
      if (retten) await schreiben(wurzel, `Entfernt/${teile.at(-1)}`, await (await o.getFileHandle(teile.at(-1))).getFile());
      await o.removeEntry(teile.at(-1));
    } catch { /* von Hand verschoben oder gelöscht */ }
  };
  const ziele = new Set(pf.values());
  for (const d of l) {
    const pfad = pf.get(d.id), marke = `${d.bytes}-${d.seiten}`, alt = stand[d.id];
    let da = alt?.pfad === pfad && alt.marke === marke;
    if (da) { try { const t = pfad.split("/"); await (await unterordner(wurzel, t.slice(0, -1))).getFileHandle(t.at(-1)); } catch { da = false; } }
    if (!da) { await schreiben(wurzel, pfad, await app.daten.dateiLaden(d.datei_pfad)); geholt.push(d.id); if (alt && alt.pfad !== pfad && !ziele.has(alt.pfad)) await weg(alt.pfad, false); }
    neu[d.id] = { pfad, marke };
    melde(++n, l.length);
  }
  for (const [id, a] of Object.entries(stand)) if (!neu[id] && !ziele.has(a.pfad)) await weg(a.pfad, true);
  await schreiben(wurzel, "Verzeichnis.csv", verzeichnis(app.S, l, pf));
  const { ich, nutzung, ...sicherung } = app.S;
  await schreiben(wurzel, "dossier-daten.json", JSON.stringify(sicherung, null, 1));
  await schreiben(wurzel, "dossier-stand.json", JSON.stringify(neu));
  if (geholt.length) app.daten.downloadMerken(geholt, "ordner");
  return { gesamt: l.length, geschrieben: geholt.length };
}

export async function ordnerSichern(app, neuWaehlen) {
  let o = neuWaehlen ? null : await gemerkterOrdner();
  if (o && (await o.queryPermission({ mode: "readwrite" })) !== "granted" && (await o.requestPermission({ mode: "readwrite" })) !== "granted") o = null;
  if (!o) { try { o = await window.showDirectoryPicker({ mode: "readwrite", id: "dossier" }); } catch { return null; } await speicher("readwrite", (s) => s.put(o, "ordner")).catch(() => {}); }
  const f = fortschritt("Ordner wird abgeglichen");
  try { const r = await abgleichen(app, o, (n, von) => { if (f.abgebrochen()) throw new Error("Abgleich abgebrochen. Beim nächsten Mal geht es weiter."); f.setze(n, von); }); f.zu(); melden(`${mz(r.geschrieben, "Dokument", "Dokumente")} neu gesichert, ${r.gesamt} insgesamt in «${o.name}»`); return { name: o.name, ...r }; }
  catch (x) { f.zu(); melden(fehlerText(x)); return null; }
}
