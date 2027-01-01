// Verbindung zu Supabase. Die Demo (demo.js) bietet dieselben Funktionen mit Beispieldaten.
const { url, key } = window.DOSSIER;

export const DOK_FELDER = "id,erstellt_von,titel,absender,typ,kategorie,datum,betrag,waehrung,nummer,bezahlt_am,zusammenfassung,tags,personen,immobilien,vertrag_id,vertrag_vorschlag,steuerjahr,blatt_von,blatt_bis,blatt_total,unvollstaendig,gehoert_zu,gehoert_davor,nicht_zu,extras,original_ort,original_noetig,notiz,status,unsicher,hinweis,sichtbarkeit,seiten,bytes,herkunft,datei_pfad,geloescht_am,erstellt_am,geaendert_am";
const FELDER = { dokumente: DOK_FELDER };

const deutsch = (f) => {
  const t = f?.message || String(f);
  if (/Invalid login credentials/i.test(t)) return "E-Mail oder Passwort stimmt nicht.";
  if (f?.code === "mfa_verification_failed" || /invalid totp|invalid mfa/i.test(t)) return "Der Code stimmt nicht. Nimm den Code, den die App gerade anzeigt.";
  if (f?.code === "mfa_challenge_expired") return "Das hat zu lange gedauert. Gib den aktuellen Code ein.";
  if (/mfa.*(not_enabled|disabled)|mfa enroll.*disabled/i.test(`${f?.code} ${t}`)) return "Die Zwei-Faktor-Anmeldung ist in Supabase ausgeschaltet (Authentication, Multi-Factor).";
  if (f?.code === "insufficient_aal" || /AAL2/i.test(t)) return "Dafür brauchst du den Code aus deiner Authenticator-App. Melde dich neu an.";
  if (/rate limit/i.test(t) || f?.status === 429) return "Zu viele Versuche. Warte eine Minute.";
  if (f?.code === "same_password") return "Das ist das bisherige Passwort. Wähle ein anderes.";
  if (f?.code === "weak_password" && !/at least/i.test(t)) return "Dieses Passwort ist zu einfach. Wähle ein anderes.";
  if (["session_not_found", "session_expired", "refresh_token_not_found", "PGRST301", "PGRST303"].includes(f?.code) || /session missing|jwt expired/i.test(t)) return "Deine Anmeldung ist abgelaufen. Lade die Seite neu und melde dich an.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(t)) return "Keine Verbindung. Prüfe das Internet und versuche es nochmals.";
  if (/row-level security|permission denied/i.test(t)) return "Dafür hat dein Konto keine Berechtigung.";
  if (/at least (\d+) characters/i.test(t)) return `Das Passwort braucht mindestens ${/at least (\d+)/i.exec(t)[1]} Zeichen.`;
  if (/exceeded the maximum allowed size|too large/i.test(t)) return "Die Datei ist zu gross (höchstens 50 MB pro Dokument).";
  if (/object not found/i.test(t)) return "Die Datei wurde nicht gefunden.";
  if (f?.code === "P0001") return t; // eigene Meldungen aus der Datenbank
  console.error(f);
  return "Das hat nicht geklappt. Versuche es nochmals.";
};
const pruefe = ({ data, error }) => { if (error) throw new Error(deutsch(error)); return data; };

export function supabaseDaten() {
  const sb = window.supabase.createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
  const eimer = () => sb.storage.from("dokumente");

  async function alles(tabelle, felder = "*", ordnung = "id") {
    const zeilen = [];
    for (let ab = 0; ; ab += 1000) {
      const teil = pruefe(await sb.from(tabelle).select(felder).order(ordnung).range(ab, ab + 999));
      zeilen.push(...teil);
      if (teil.length < 1000) return zeilen;
    }
  }

  return {
    demo: false,
    async sitzung() { const { data } = await sb.auth.getSession(); return data.session?.user ?? null; },
    async anmelden(email, passwort) { return pruefe(await sb.auth.signInWithPassword({ email, password: passwort })).user; },
    async abmelden(wo = "local") { pruefe({ error: null, ...(await sb.auth.signOut({ scope: wo })) }); },
    async passwort(neu) { pruefe(await sb.auth.updateUser({ password: neu })); await sb.auth.signOut({ scope: "others" }); },
    // Was fehlt noch? «gut», «code», «startpasswort» oder «abgelaufen». Die Datenbank entscheidet.
    async sitzungPruefen() { return pruefe(await sb.rpc("sitzung_pruefen")); },
    async kontenSicherheit() { return pruefe(await sb.rpc("konten_sicherheit")); },
    async protokoll() { return pruefe(await sb.from("protokoll").select("*").order("id", { ascending: false }).limit(200)); },
    // Ein fehlender Eintrag im Protokoll soll den Download nicht verhindern
    async downloadMerken(ids, art) { const { error } = await sb.rpc("download_merken", { ids, art }); if (error) console.warn("Protokoll", error); },
    async faktoren() { return pruefe(await sb.auth.mfa.listFactors()).totp; },
    async faktorNeu() {
      const { all } = pruefe(await sb.auth.mfa.listFactors());
      for (const f of all) if (f.status !== "verified") pruefe(await sb.auth.mfa.unenroll({ factorId: f.id })); // abgebrochene Versuche
      const namen = new Set(all.map((f) => f.friendly_name));
      let n = 1; while (namen.has(`Gerät ${n}`)) n++;
      const d = pruefe(await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Gerät ${n}`, issuer: "Dossier" }));
      return { id: d.id, qr: d.totp.qr_code, geheim: d.totp.secret, link: d.totp.uri };
    },
    async codePruefen(code, id) {
      const ids = id ? [id] : (await this.faktoren()).map((f) => f.id);
      let fehler;
      for (const i of ids) { const r = await sb.auth.mfa.challengeAndVerify({ factorId: i, code }); if (!r.error) return; fehler = r.error; }
      throw new Error(deutsch(fehler));
    },
    async faktorWeg(id) { pruefe(await sb.auth.mfa.unenroll({ factorId: id })); await sb.auth.refreshSession(); },
    async einrichten(name) { return pruefe(await sb.rpc("haushalt_einrichten", { haushalt_name: name })); },

    async laden() {
      const seit = new Date(); seit.setDate(1); seit.setHours(0, 0, 0, 0);
      const [haushalte, mitglieder, personen, immobilien, spalten, vertraege, dokumente, fristen, ansichten, nutzung] = await Promise.all([
        alles("haushalte"), alles("mitglieder", "*", "erstellt_am"), alles("personen", "*", "reihenfolge"), alles("immobilien", "*", "reihenfolge"),
        alles("spalten", "*", "reihenfolge"), alles("vertraege"), alles("dokumente", DOK_FELDER), alles("fristen"), alles("ansichten", "*", "erstellt_am"),
        sb.from("ki_nutzung").select("kosten_usd,aktion").gte("zeit", seit.toISOString()).limit(1000).then(pruefe),
      ]);
      return { haushalt: haushalte[0] ?? null, mitglieder, personen, immobilien, spalten, vertraege, dokumente, fristen, ansichten, nutzung };
    },
    async einfuegen(tabelle, zeile) { return pruefe(await sb.from(tabelle).insert(zeile).select(FELDER[tabelle] ?? "*").single()); },
    async aendern(tabelle, id, werte, schluessel = "id") {
      const z = pruefe(await sb.from(tabelle).update(werte).eq(schluessel, id).select(FELDER[tabelle] ?? "*"));
      if (!z.length) throw new Error("Dafür hat dein Konto keine Berechtigung.");
      return z[0];
    },
    async loeschen(tabelle, id) { pruefe(await sb.from(tabelle).delete().eq("id", id)); },
    async holen(tabelle, id) { return pruefe(await sb.from(tabelle).select(FELDER[tabelle] ?? "*").eq("id", id).maybeSingle()); },
    async fristenZu(dokId) { return pruefe(await sb.from("fristen").select("*").eq("dokument_id", dokId)); },
    async importFinden(sha) { return pruefe(await sb.from("importe").select("*").eq("sha256", sha).maybeSingle()); },
    async volltext(id) { return pruefe(await sb.from("dokumente").select("volltext").eq("id", id).single()).volltext; },
    async suchen(suche) { return pruefe(await sb.rpc("dokumente_suchen", { suche })); },

    async dateiLaden(pfad) { return (pruefe(await eimer().download(pfad))).arrayBuffer(); },
    async dateiSpeichern(pfad, bytes, ersetzen = false) {
      const inhalt = new Blob([bytes], { type: "application/pdf" });
      pruefe(ersetzen ? await eimer().update(pfad, inhalt, { contentType: "application/pdf", cacheControl: "0" })
        : await eimer().upload(pfad, inhalt, { contentType: "application/pdf", cacheControl: "0" }));
    },
    async dateienLoeschen(pfade) { if (pfade.length) pruefe(await eimer().remove(pfade)); },

    async ki(aktion, daten = {}) {
      const { data: { session } } = await sb.auth.getSession();
      let r;
      try {
        r = await fetch(`${url}/functions/v1/dossier`, {
          method: "POST", headers: { Authorization: `Bearer ${session?.access_token}`, apikey: key, "Content-Type": "application/json" },
          body: JSON.stringify({ aktion, ...daten }),
        });
      } catch (f) { throw new Error(deutsch(f)); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.fehler || (r.status === 504 || r.status === 546 ? "Die Analyse hat zu lange gedauert. Versuche es nochmals." : `Die KI-Funktion antwortet nicht (${r.status}).`));
      return d;
    },
  };
}
