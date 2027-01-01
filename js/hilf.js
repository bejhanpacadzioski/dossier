// Kleine Helfer: DOM, Formate, Daten

export function h(tag, eig, ...kinder) {
  const el = tag === "svg" || tag === "path" ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(eig || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.setAttribute("class", v);
    else if (k === "style" && typeof v === "object") for (const [s, w] of Object.entries(v)) el.style.setProperty(s, w);
    else if (k === "value") el.value = v;
    else if (k === "checked" || k === "disabled" || k === "selected" || k === "multiple" || k === "indeterminate") el[k] = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kind of kinder.flat(Infinity)) {
    if (kind === null || kind === undefined || kind === false) continue;
    el.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  // Auswahlfelder brauchen ihren Wert erst, wenn die Optionen da sind
  if (tag === "select" && eig && eig.value !== undefined) el.value = eig.value;
  return el;
}

const PFADE = {
  suche: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21",
  start: "M4 20V5h4v15M8 20V5h4v15M13 20l-.6-14.4 3.9-.6L18 20M3 20h18",
  blatt: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  vertrag: "M7 3h10v18l-5-3-5 3zM10 8h4M10 12h4",
  frist: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  plus: "M12 5v14M5 12h14",
  rad: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  zurueck: "M15 5l-7 7 7 7",
  weiter: "M9 5l7 7-7 7",
  zu: "M6 6l12 12M18 6 6 18",
  haken: "M5 12.5l4.5 4.5L19 7.5",
  drehen: "M19 12a7 7 0 1 1-2-4.9M19 4v4h-4",
  schere: "M4 12h3M10 12h4M17 12h3M12 3v5M12 16v5",
  korb: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
  laden: "M12 4v11M7 11l5 5 5-5M5 20h14",
  frage: "M4 5h16v11h-8l-5 4v-4H4zM9 10h6",
  schloss: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  kamera: "M4 8h4l1.5-3h5L16 8h4v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  mehr: "M5 12h.01M12 12h.01M19 12h.01",
  spalten: "M4 5h16v14H4zM9.5 5v14M15 5v14",
  stern: "M7 4h10v16l-5-4-5 4z",
};
export const icon = (name, eig = {}) => h("svg", { viewBox: "0 0 24 24", class: "ic", "aria-hidden": "true", ...eig }, h("path", { d: PFADE[name] }));

export const leeren = (el, ...neu) => { el.replaceChildren(...neu.flat(Infinity).filter((n) => n || n === 0)); return el; };

// ---------------------------------------------------------------- Datum
const zwei = (n) => String(n).padStart(2, "0");
export const iso = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
export const heute = () => iso(new Date());
export const vonIso = (s) => { const [j, m, t] = s.split("-").map(Number); return new Date(j, m - 1, t); };
export const datum = (s) => (s ? `${s.slice(8, 10)}.${s.slice(5, 7)}.${s.slice(0, 4)}` : "");
export function plusMonate(s, n) {
  const d = vonIso(s), tag = d.getDate();
  // Der letzte Tag eines Monats bleibt der letzte Tag
  const letzter = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() === tag;
  const ziel = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const max = new Date(ziel.getFullYear(), ziel.getMonth() + 1, 0).getDate();
  ziel.setDate(letzter ? max : Math.min(tag, max));
  return iso(ziel);
}
export const tageBis = (s) => Math.round((vonIso(s) - vonIso(heute())) / 864e5);
export function relativ(s) {
  const t = tageBis(s);
  if (t === 0) return "heute";
  if (t === 1) return "morgen";
  if (t === -1) return "gestern";
  if (t < 0) return t > -60 ? `seit ${-t} Tagen` : `seit ${Math.round(-t / 30.4)} Monaten`;
  return t < 60 ? `in ${t} Tagen` : t < 700 ? `in ${Math.round(t / 30.4)} Monaten` : `in ${Math.round(t / 365)} Jahren`;
}

// ---------------------------------------------------------------- Zahlen und Text
export const zahl = (n, stellen = 2) => {
  const [g, r] = Math.abs(n).toFixed(stellen).split(".");
  return (n < 0 ? "−" : "") + g.replace(/\B(?=(\d{3})+(?!\d))/g, "’") + (r ? "." + r : "");
};
export const geld = (n, w = "CHF") => (n === null || n === undefined || n === "" ? "" : `${w} ${zahl(Number(n))}`);
export const liesZahl = (s) => {
  const t = String(s).replace(/['’\s]/g, "").replace(",", ".");
  return t === "" || isNaN(Number(t)) ? null : Number(t);
};
export const mb = (b) => (b >= 1e9 ? `${zahl(b / 1e9, 2)} GB` : b >= 1e6 ? `${zahl(b / 1e6, 1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
export const mz = (n, ein, viele) => `${n} ${n === 1 ? ein : viele}`;
export const glatt = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

export const dateiteil = (s) => String(s || "").normalize("NFC").replace(/[\\/:*?"<>|#%&{}$!'@+`=\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80);
export const dateiname = (d) => [d.datum || "ohne Datum", dateiteil(d.absender), dateiteil(d.titel) || "Dokument"].filter(Boolean).join("_").replace(/ /g, "-") + ".pdf";

export function speichern(blob, name) {
  if (window.DOSSIER?.vorschau) return melden("In dieser Vorschau sind Downloads gesperrt. In deiner eigenen Installation gehen sie.");
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------------------------------------------------------------- Hinweise und Dialoge
// Eigene Meldungen sind gewöhnliche «Error» und zum Lesen gedacht. Alles andere (TypeError, DOMException …) ist technisch.
export function fehlerText(f) {
  if (f?.constructor === Error) return f.message;
  console.error(f);
  return "Das hat nicht geklappt. Versuche es nochmals.";
}
export function melden(text, aktion) {
  document.querySelector(".meldung")?.remove();
  const el = h("div", { class: "meldung", role: "status" }, h("span", {}, text),
    aktion && h("button", { class: "knopf-text", onclick: () => { el.remove(); aktion.tun(); } }, aktion.text));
  document.body.append(el);
  setTimeout(() => el.remove(), aktion ? 8000 : 4500);
}

export function dialog(titel, inhalt, knoepfe = []) {
  return new Promise((fertig) => {
    let wert;
    const d = h("dialog", { class: "dialog", "aria-label": titel, onclose: () => { d.remove(); fertig(wert); } });
    const zu = (w) => { wert = w; d.close(); };
    const koerper = typeof inhalt === "function" ? inhalt(zu) : inhalt;
    d.append(h("div", { class: "dialog-kopf" }, h("h2", {}, titel), h("button", { class: "knopf-icon", "aria-label": "Schliessen", onclick: () => zu() }, icon("zu"))),
      h("div", { class: "dialog-inhalt" }, koerper));
    if (knoepfe.length) d.append(h("div", { class: "dialog-fuss" }, knoepfe.map((k) => h("button", {
      class: k.art || "knopf", onclick: async (e) => {
        const b = e.currentTarget; b.disabled = true;
        try { if (!k.tun) return zu(k.wert); const w = await k.tun(); if (w !== false) zu(w); } catch (f) { melden(fehlerText(f)); } finally { b.disabled = false; }
      } }, k.text))));
    document.body.append(d);
    d.showModal();
  });
}
export const fragen = (titel, text, ja = "Ja", gefahr = false) => dialog(titel, h("p", {}, text), [
  { text: "Abbrechen", art: "knopf", wert: false },
  { text: ja, art: gefahr ? "knopf knopf-gefahr" : "knopf knopf-haupt", wert: true }]).then(Boolean);
