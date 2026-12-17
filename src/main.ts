import './style.css';
import './thema';
import * as speicher from './speicher';
import { blattSvg, staerkeTeile } from './blatt';
import { dekodieren, linkFuer, kompakt, ausLinkLesen, sicherungsLinks } from './codec';
import { PDF_DATEN_KONTEN, kontenJson, pdfMitDaten, dateiName, herunterladen, qrSvg, qrBausteine, qrPngSpeichern, qrSicherungPdf } from './export';
import { KameraLeser, codeAusDatei, kameraVerfuegbar } from './qrleser';
import { lagekarteGeraet } from './geraete';
import { LAGEKARTE_ADRESSE, LAGEKARTE_FENSTER, LAGEKARTE_VORHANDEN, LagekarteBruecke, NOCH_NICHT, anLagekarteUebergeben } from './lagekarte';
import { datenAuslesen } from './pdfdaten';
import {
  ladeKatalog, zeichenUrl, zeichenName, kategorieName, kategorienFuer, istEinheit, zeichenErlaubt,
} from './zeichen';
import { leereStaerke, normalisieren, type Eintrag, type EintragKraft, type Schadenkonto, type Spalte, type Staerke, type Zeichen } from './typen';

// ---------- DOM-Hilfen ----------
function $<T extends Element = HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error('Element fehlt: ' + sel);
  return el;
}
const inp = (sel: string): HTMLInputElement => $<HTMLInputElement>(sel);

const SPALTEN: readonly Spalte[] = ['s', 'k'];
const istSpalte = (v: string | undefined): v is Spalte => v === 's' || v === 'k';

let aktuell: Schadenkonto | null = null;

interface WahlZiel {
  spalte: Spalte;
  /** null = neuer Eintrag, sonst Zeichen eines vorhandenen Eintrags ersetzen */
  index: number | null;
  erlaubt: string[];
}
let wahlZiel: WahlZiel | null = null;

let meldungTimer: ReturnType<typeof setTimeout> | undefined;
function melde(text: string, ms = 2600): void {
  const m = $('#meldung');
  m.textContent = text;
  m.classList.add('sichtbar');
  clearTimeout(meldungTimer);
  meldungTimer = setTimeout(() => m.classList.remove('sichtbar'), ms);
}

function entprellt<A extends unknown[]>(fn: (...a: A) => unknown, ms: number): (...a: A) => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  return (...a: A) => {
    clearTimeout(t);
    t = setTimeout(() => void fn(...a), ms);
  };
}

const esc = (s: string | number | null | undefined): string =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const fehlerText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const grobeEingabe = (): boolean => matchMedia('(pointer: coarse)').matches;

// ---------- Liste ----------
function nachNummer(a: Schadenkonto, b: Schadenkonto): number {
  return a.nr.localeCompare(b.nr, 'de', { numeric: true });
}

function zeigeListe(): void {
  const liste = speicher.alle().sort(nachNummer);
  $('#konten').innerHTML = liste.length
    ? liste
        .map(
          (k) => `<li><button class="eintrag-liste${aktuell && k.id === aktuell.id ? ' aktiv' : ''}" data-id="${esc(k.id)}">
            <span class="kreis">${esc(k.nr || '–')}</span>
            <span class="liste-text"><strong>${esc(k.st.split('\n')[0] || 'ohne Schadenstelle')}</strong>
            <small>${k.s.length} Schäden · ${k.k.length} Kräfte</small></span></button></li>`
        )
        .join('')
    : '<li class="leer">Noch keine Schadenkonten.</li>';
}

function oeffne(k: Schadenkonto): void {
  sichern();
  aktuell = k;
  inp('#f-nr').value = k.nr;
  $<HTMLTextAreaElement>('#f-st').value = k.st;
  inp('#f-el').value = k.el;
  inp('#f-fm').value = k.fm;
  zeigeEintraege();
  zeigeListe();
  vorschau();
  document.body.classList.remove('liste-offen');
}

function istLeer(k: Schadenkonto): boolean {
  return !k.st && !k.el && !k.fm && !k.s.length && !k.k.length;
}

/**
 * Start: alle bisherigen Schadenkonten löschen und mit einem leeren Schadenkonto Nr. 1 beginnen.
 * Sind Schadenkonten mit Inhalt vorhanden, öffnet sich vorher ein Dialog mit Sicherungsmöglichkeit.
 */
function startseite(): void {
  sichern();
  const mitInhalt = speicher.alle().filter((k) => !istLeer(k)).length;
  if (mitInhalt === 0) {
    neuBeginnen();
    return;
  }
  $('#start-anzahl').textContent = mitInhalt === 1 ? '1 Schadenkonto mit Inhalt' : `${mitInhalt} Schadenkonten mit Inhalt`;
  $('#start-gesichert').hidden = true;
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
  $<HTMLDialogElement>('#dlg-start').showModal();
}

function neuBeginnen(): void {
  $<HTMLDialogElement>('#dlg-start').close();
  history.replaceState(null, '', location.pathname + location.search);
  const hatteInhalt = speicher.alle().some((k) => !istLeer(k));
  speicher.alleLoeschen();
  ungespeichert = null;
  aktuell = null;
  neu();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (hatteInhalt) melde('Alle bisherigen Schadenkonten gelöscht.');
}

/** Lädt die Sicherungsdatei (JSON) mit allen Schadenkonten herunter. */
function sicherungSpeichern(): void {
  sichern();
  const jetzt = new Date();
  const stempel = jetzt.toISOString().slice(0, 10) + '_' + jetzt.toTimeString().slice(0, 5).replace(':', '-');
  herunterladen(
    new Blob([speicher.sicherungJson()], { type: 'application/json' }),
    `Schadenkonten_Sicherung_${stempel}.json`
  );
}

function neu(): void {
  sichern();
  const k = speicher.leer(speicher.naechsteNummer());
  speicher.speichere(k);
  oeffne(k);
  $('#f-st').focus();
}

/** Konto mit noch nicht gespeicherten Änderungen (Speichern ist entprellt). */
let ungespeichert: Schadenkonto | null = null;

/** Offene Änderungen sofort speichern – vor jedem Wechsel, Löschen oder Export. */
function sichern(): void {
  if (!ungespeichert) return;
  speicher.speichere(ungespeichert);
  ungespeichert = null;
}

const speichernSpaeter = entprellt(() => {
  sichern();
  zeigeListe();
}, 300);

const vorschau = entprellt(async () => {
  if (!aktuell) return;
  const { svg, ueberlauf } = await blattSvg(aktuell);
  $('#blatt').innerHTML = svg;
  $('#warnung').hidden = !ueberlauf;
}, 120);

function geaendert(): void {
  ungespeichert = aktuell;
  speichernSpaeter();
  vorschau();
}

// ---------- Einträge ----------
function eintraegeVon(k: Schadenkonto, spalte: Spalte): Eintrag[] {
  return spalte === 's' ? k.s : k.k;
}

function zeigeEintraege(): void {
  if (!aktuell) return;
  for (const spalte of SPALTEN) {
    const eintraege = eintraegeVon(aktuell, spalte);
    $('#liste-' + spalte).innerHTML = eintraege.length
      ? eintraege.map((e, i) => eintragHtml(spalte, e, i, eintraege.length)).join('')
      : `<li class="leer">Noch keine Einträge – „+ Zeichen“ wählen.</li>`;
  }
}

function staerkeHtml(st: Staerke | undefined): string {
  const t = staerkeTeile(st);
  return t ? `${esc(t.vorn)}<u>${esc(t.gesamt)}</u>` : '';
}

function eintragHtml(spalte: Spalte, e: Eintrag, i: number, n: number): string {
  const st = e.st ?? leereStaerke();
  const funk = spalte === 'k' && istEinheit(e.z);
  return `<li class="eintrag" data-spalte="${spalte}" data-i="${i}">
    <button class="zeichen-knopf" data-aktion="wechseln" title="Zeichen ändern">
      ${e.z ? `<img src="${zeichenUrl(e.z)}" alt="">` : '<span>?</span>'}
    </button>
    <div class="eintrag-felder">
      <div class="eintrag-name">${esc(e.z ? zeichenName(e.z) : 'kein Zeichen')}</div>
      <div class="feldreihe eng">
        <label class="feld feld-anzahl">Anzahl<input data-feld="n" value="${esc(e.n)}" inputmode="numeric" maxlength="6"></label>
        <label class="feld feld-breit">Text<input data-feld="t" value="${esc(e.t)}" placeholder="optional"></label>
      </div>
      ${
        funk
          ? `<label class="feld">Funkrufname<input data-feld="f" value="${esc(e.f)}" placeholder="z. B. Heros Lehrte 22/52" autocomplete="off"></label>`
          : ''
      }
      ${
        spalte === 'k'
          ? `<div class="staerke">
        <span>Stärke</span>
        <label title="Führer">F<input data-st="0" value="${esc(st[0])}" inputmode="numeric" maxlength="3"></label>
        <label title="Unterführer">UF<input data-st="1" value="${esc(st[1])}" inputmode="numeric" maxlength="3"></label>
        <label title="Helfer">H<input data-st="2" value="${esc(st[2])}" inputmode="numeric" maxlength="3"></label>
        <output>${staerkeHtml(st)}</output>
      </div>`
          : ''
      }
    </div>
    <div class="eintrag-knoepfe">
      <button class="knopf-flach" data-aktion="hoch" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">▲</button>
      <button class="knopf-flach" data-aktion="runter" ${i === n - 1 ? 'disabled' : ''} aria-label="nach unten">▼</button>
      <button class="knopf-flach gefahr" data-aktion="weg" aria-label="entfernen">✕</button>
    </div>
  </li>`;
}

interface EintragsBezug {
  li: HTMLElement;
  spalte: Spalte;
  i: number;
}

function eintragAus(el: Element): EintragsBezug | null {
  const li = el.closest<HTMLElement>('.eintrag');
  const spalte = li?.dataset.spalte;
  if (!li || !istSpalte(spalte)) return null;
  return { li, spalte, i: Number(li.dataset.i) };
}

function onEintragEingabe(ev: Event): void {
  const ziel = ev.target;
  if (!(ziel instanceof HTMLInputElement) || !aktuell) return;
  const z = eintragAus(ziel);
  if (!z) return;
  const feld = ziel.dataset.feld;
  if (z.spalte === 's') {
    const e = aktuell.s[z.i];
    if (!e) return;
    if (feld === 'n' || feld === 't') e[feld] = ziel.value;
  } else {
    const e: EintragKraft | undefined = aktuell.k[z.i];
    if (!e) return;
    if (feld === 'n' || feld === 't' || feld === 'f') e[feld] = ziel.value;
    const stIndex = ziel.dataset.st;
    if (stIndex === '0' || stIndex === '1' || stIndex === '2') {
      const wert = ziel.value.replace(/\D+/g, '');
      if (wert !== ziel.value) ziel.value = wert;
      e.st[Number(stIndex)] = wert;
      const out = z.li.querySelector('output');
      if (out) out.innerHTML = staerkeHtml(e.st);
    }
  }
  geaendert();
}

function tausche<T>(l: T[], a: number, b: number): void {
  const x = l[a];
  const y = l[b];
  if (x === undefined || y === undefined) return;
  l[a] = y;
  l[b] = x;
}

function onEintragKlick(ev: Event): void {
  if (!(ev.target instanceof Element) || !aktuell) return;
  const b = ev.target.closest<HTMLButtonElement>('button[data-aktion]');
  if (!b) return;
  const z = eintragAus(b);
  if (!z) return;
  const l: Eintrag[] = eintraegeVon(aktuell, z.spalte);
  switch (b.dataset.aktion) {
    case 'wechseln':
      void waehleZeichen(z.spalte, z.i);
      return;
    case 'hoch':
      tausche(l, z.i - 1, z.i);
      break;
    case 'runter':
      tausche(l, z.i + 1, z.i);
      break;
    case 'weg':
      l.splice(z.i, 1);
      break;
    default:
      return;
  }
  zeigeEintraege();
  geaendert();
}

// ---------- Zeichenauswahl ----------
async function waehleZeichen(spalte: Spalte, index: number | null): Promise<void> {
  const katalog = await ladeKatalog();
  const sel = $<HTMLSelectElement>('#z-kategorie');
  const alleKat = [...new Set(katalog.map((z) => z.k))];
  const { oben, weitere } = kategorienFuer(spalte, alleKat);
  wahlZiel = { spalte, index, erlaubt: [...oben, ...weitere] };
  const opt = (k: string): string => `<option value="${esc(k)}">${esc(kategorieName(k, spalte))}</option>`;
  sel.innerHTML =
    `<option value="">Alle Kategorien</option>` +
    `<optgroup label="${spalte === 's' ? 'Für Schäden' : 'Für Kräfte'}">${oben.map(opt).join('')}</optgroup>` +
    (weitere.length ? `<optgroup label="Weitere">${weitere.map(opt).join('')}</optgroup>` : '');
  sel.value = oben[0] ?? '';
  inp('#z-suche').value = '';
  await zeigeZeichen();
  $<HTMLDialogElement>('#dlg-zeichen').showModal();
  if (!grobeEingabe()) inp('#z-suche').focus();
}

async function zeigeZeichen(): Promise<void> {
  const ziel = wahlZiel;
  if (!ziel) return;
  const katalog = await ladeKatalog();
  const kat = $<HTMLSelectElement>('#z-kategorie').value;
  const q = inp('#z-suche').value.trim().toLowerCase();
  const begriffe = q.split(/\s+/).filter(Boolean);
  let treffer = katalog.filter((z) => {
    if (!ziel.erlaubt.includes(z.k) || !zeichenErlaubt(ziel.spalte, z)) return false;
    if (kat && z.k !== kat && !q) return false;
    const heu = (z.n + ' ' + z.id).toLowerCase().replace(/[_/]/g, ' ');
    return begriffe.every((b) => heu.includes(b));
  });
  if (q) {
    const rang = (z: Zeichen): number => {
      const n = z.n.toLowerCase();
      return (n === q ? 0 : n.startsWith(q) ? 1 : 2) * 2 + (kat && z.k !== kat ? 1 : 0);
    };
    treffer.sort((a, b) => rang(a) - rang(b));
  }
  treffer = treffer.slice(0, 400);
  $('#z-raster').innerHTML = treffer.length
    ? treffer
        .map(
          (z) => `<button class="zeichen-wahl" data-id="${esc(z.id)}" title="${esc(z.n)} (${esc(kategorieName(z.k, ziel.spalte))})">
          <img src="${zeichenUrl(z.id)}" alt="" loading="lazy"><span>${esc(z.n)}</span></button>`
        )
        .join('')
    : '<p class="leer">Kein Zeichen gefunden.</p>';
}

function zeichenGewaehlt(id: string): void {
  if (!wahlZiel || !aktuell) return;
  const { spalte, index } = wahlZiel;
  if (index == null) {
    if (spalte === 'k') aktuell.k.push({ z: id, n: '', t: '', f: '', st: leereStaerke() });
    else aktuell.s.push({ z: id, n: '', t: '' });
  } else {
    const e = eintraegeVon(aktuell, spalte)[index];
    if (e) e.z = id;
  }
  $<HTMLDialogElement>('#dlg-zeichen').close();
  zeigeEintraege();
  geaendert();
  const ol = $('#liste-' + spalte);
  const li = index == null ? ol.lastElementChild : ol.children[index];
  const feld = li?.querySelector<HTMLInputElement>('input[data-feld="n"]');
  if (feld && !grobeEingabe()) feld.focus();
}

// ---------- Export / Teilen ----------
async function pdf(konten: Schadenkonto[]): Promise<void> {
  const erstes = konten[0];
  if (!erstes) return;
  melde('PDF wird erzeugt …', 10000);
  try {
    const bytes = await pdfMitDaten(konten, { qrImPdf: inp('#opt-qr-pdf').checked });
    const name = konten.length === 1 ? dateiName(erstes) : 'Schadenkonten';
    herunterladen(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), name + '.pdf');
    melde('PDF erstellt.');
  } catch (e) {
    console.error(e);
    melde('PDF-Export fehlgeschlagen: ' + fehlerText(e), 6000);
  }
}

async function drucken(): Promise<void> {
  if (!aktuell) return;
  // QR-Code wie beim PDF-Export (Option „QR-Code unten rechts auf PDF und Ausdruck“)
  const qr = inp('#opt-qr-pdf').checked ? qrBausteine(await linkFuer(aktuell)) : null;
  const { svg } = await blattSvg(aktuell, { qr });
  $('#druckblatt').innerHTML = svg;
  await document.fonts.ready;
  window.print();
}

async function teilen(): Promise<void> {
  if (!aktuell) return;
  const link = await linkFuer(aktuell);
  $<HTMLTextAreaElement>('#link').value = link;
  try {
    $('#qr').innerHTML = qrSvg(link);
  } catch {
    $('#qr').innerHTML =
      '<p class="warnung">Für einen QR-Code ist das Schadenkonto zu umfangreich. Der Link funktioniert trotzdem.</p>';
  }
  $('#btn-teilen-nativ').hidden = !('share' in navigator);
  $<HTMLDialogElement>('#dlg-teilen').showModal();
}

async function qrPng(): Promise<void> {
  if (!aktuell) return;
  await qrPngSpeichern($<HTMLTextAreaElement>('#link').value, dateiName(aktuell) + '_QR.png');
}

// ---------- Übernehmen (Datei, QR-Code, Sammel-Link) ----------
/**
 * Übernimmt Schadenkonten: gleiche Kennung → wiederhergestellt, sonst zusätzlich.
 * Ein leeres aktuelles Schadenkonto (z. B. nach „Start“) wird dabei entfernt.
 */
function uebernehmenUndZeigen(konten: Schadenkonto[], quelle: string): void {
  sichern();
  const leeresAktuelles = aktuell && istLeer(aktuell) ? aktuell.id : null;
  const { neu: n, ersetzt } = speicher.uebernehmen(konten);
  if (leeresAktuelles && n + ersetzt > 0 && !konten.some((k) => k.id === leeresAktuelles)) {
    speicher.loesche(leeresAktuelles);
    aktuell = null;
  }
  const teile = [n && `${n} neu`, ersetzt && `${ersetzt} wiederhergestellt`].filter(Boolean).join(', ');
  melde(`${quelle}: ${teile || 'nichts übernommen'}.`, 4000);
  const erstes = konten[0] ? speicher.hole(konten[0].id) : null;
  const a = erstes ?? (aktuell && speicher.hole(aktuell.id)) ?? speicher.alle().sort(nachNummer)[0];
  if (a) oeffne(a);
  else zeigeListe();
}

// ---------- Sicherung als QR-Code ----------
let qrsCodes: { link: string; anzahl: number }[] = [];
let qrsIndex = 0;

async function sicherungAlsQr(): Promise<void> {
  sichern();
  const konten = speicher.alle().filter((k) => !istLeer(k)).sort(nachNummer);
  if (!konten.length) {
    melde('Es gibt noch keine Schadenkonten mit Inhalt.');
    return;
  }
  qrsCodes = await sicherungsLinks(konten);
  qrsIndex = 0;
  const n = qrsCodes.length;
  $('#qrs-hinweis').textContent =
    `Enthält alle ${konten.length} Schadenkonten mit Inhalt` +
    (n > 1 ? ` – verteilt auf ${n} Codes, bitte alle nacheinander einlesen.` : '.') +
    ' Auf dem anderen Gerät unter „Sicherung“ → „QR-Code einlesen“ scannen.';
  $('#qrs-blaettern').hidden = n < 2;
  zeigeQrs();
  $<HTMLDialogElement>('#dlg-qr-sicherung').showModal();
}

function zeigeQrs(): void {
  const c = qrsCodes[qrsIndex];
  if (!c) return;
  try {
    $('#qrs-bild').innerHTML = qrSvg(c.link);
  } catch {
    $('#qrs-bild').innerHTML = '<p class="warnung">Dieses Schadenkonto ist zu umfangreich für einen QR-Code. Bitte „Sicherung als Datei“ verwenden.</p>';
  }
  $('#qrs-stand').textContent = `Code ${qrsIndex + 1} von ${qrsCodes.length} · ${c.anzahl === 1 ? '1 Schadenkonto' : `${c.anzahl} Schadenkonten`}`;
  $<HTMLButtonElement>('#qrs-zurueck').disabled = qrsIndex === 0;
  $<HTMLButtonElement>('#qrs-weiter').disabled = qrsIndex >= qrsCodes.length - 1;
}

function zeitstempel(): string {
  const j = new Date();
  return j.toISOString().slice(0, 10) + '_' + j.toTimeString().slice(0, 5).replace(':', '-');
}

// ---------- QR-Code einlesen ----------
const qrGefunden = new Map<string, Schadenkonto>();
const qrGelesen = new Set<string>();
let kamera: KameraLeser | null = null;

function qrStatus(text: string, fehler = false): void {
  const el = $('#qrl-status');
  el.textContent = text;
  el.classList.toggle('fehler', fehler);
}

function qrListeZeigen(): void {
  const liste = [...qrGefunden.values()].sort(nachNummer);
  $('#qrl-liste').innerHTML = liste
    .map((k) => {
      const vorhanden = !!speicher.hole(k.id);
      return `<li><span class="kreis">${esc(k.nr || '–')}</span><span class="liste-text"><strong>${esc(
        k.st.split('\n')[0] || 'ohne Schadenstelle'
      )}</strong><small>${k.s.length} Schäden · ${k.k.length} Kräfte</small></span><span class="marke${vorhanden ? ' ersetzt' : ''}">${
        vorhanden ? 'wird wiederhergestellt' : 'neu'
      }</span></li>`;
    })
    .join('');
  const b = $<HTMLButtonElement>('#qrl-uebernehmen');
  b.disabled = liste.length === 0;
  b.textContent = liste.length ? `${liste.length} übernehmen` : 'Übernehmen';
}

async function qrTextVerarbeiten(text: string): Promise<boolean> {
  if (qrGelesen.has(text)) return true;
  let konten: Schadenkonto[];
  try {
    konten = await ausLinkLesen(text);
  } catch {
    qrStatus('Dieser QR-Code enthält kein Schadenkonto.', true);
    return false;
  }
  qrGelesen.add(text);
  for (const k of konten) qrGefunden.set(k.id || speicher.neueId(), k);
  navigator.vibrate?.(80);
  qrStatus(
    `✓ ${konten.length === 1 ? '1 Schadenkonto' : `${konten.length} Schadenkonten`} erkannt (insgesamt ${qrGefunden.size}). Weitere Codes scannen oder übernehmen.`
  );
  qrListeZeigen();
  return true;
}

async function kameraUmschalten(): Promise<void> {
  const knopf = $('#qrl-kamera-btn');
  if (kamera?.aktiv) {
    kamera.stoppen();
    $('#qrl-kamera').hidden = true;
    knopf.textContent = '📷 Kamera starten';
    return;
  }
  kamera ??= new KameraLeser($<HTMLVideoElement>('#qrl-video'), (t) => void qrTextVerarbeiten(t));
  $('#qrl-kamera').hidden = false;
  qrStatus('Kamera wird gestartet …');
  try {
    await kamera.starten();
    knopf.textContent = '■ Kamera stoppen';
    qrStatus(qrGefunden.size ? `${qrGefunden.size} erkannt – weitere Codes scannen oder übernehmen.` : 'QR-Code in den Rahmen halten …');
  } catch (e) {
    $('#qrl-kamera').hidden = true;
    const verweigert = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    qrStatus(
      verweigert
        ? 'Kein Zugriff auf die Kamera. Bitte im Browser erlauben – oder ein Foto/Bild des QR-Codes wählen.'
        : 'Kamera nicht verfügbar. Bitte ein Foto/Bild des QR-Codes wählen.',
      true
    );
  }
}

function qrLeserOeffnen(): void {
  qrGefunden.clear();
  qrGelesen.clear();
  qrListeZeigen();
  qrStatus('');
  $('#qrl-kamera').hidden = true;
  $('#qrl-kamera-btn').textContent = '📷 Kamera starten';
  $('#qrl-kamera-btn').hidden = !kameraVerfuegbar();
  $<HTMLDialogElement>('#dlg-qr-lesen').showModal();
  if (kameraVerfuegbar()) void kameraUmschalten();
  else qrStatus('Dieser Browser bietet keinen Kamerazugriff – bitte ein Foto/Bild des QR-Codes wählen.');
}

// ---------- Übergabe an die Lagekarte (wie tz-app-memo / tz-app-kraefteuebersicht) ----------
// Übergeben werden alle Schadenkonten mit Inhalt oder nur das geöffnete als Sicherungsdatei { format: 'tz-schadenkonten', … }.
// Die Lagekarte erkennt vorhandene an der Kennung und aktualisiert sie; gesetzte Nummernmarker bleiben erhalten.

/** zuletzt gewählter Umfang, damit „Auf diesem Gerät übergeben“ im Verbindungsfenster dasselbe übergibt */
let nurDieses = false;

function lagekarteDaten(): { name: string; bytes: Uint8Array; anzahl: number } {
  sichern();
  const konten = (nurDieses ? (aktuell ? [aktuell] : []) : speicher.alle()).filter((k) => !istLeer(k)).sort(nachNummer);
  return { name: 'Schadenkonten.json', bytes: new TextEncoder().encode(kontenJson(konten)), anzahl: konten.length };
}

const anzahlText = (n: number): string => (n === 1 ? '1 Schadenkonto' : `${n} Schadenkonten`);

async function mitKnopf(knopf: HTMLButtonElement, aufgabe: () => Promise<void>): Promise<void> {
  knopf.disabled = true;
  try {
    await aufgabe();
  } catch (e) {
    melde(fehlerText(e), 8000);
  } finally {
    knopf.disabled = false;
  }
}

let btnKarte: HTMLButtonElement;
let btnKarteEins: HTMLButtonElement;
/** der gedrückte der beiden Knöpfe */
const karteKnopf = (): HTMLButtonElement => (nurDieses ? btnKarteEins : btnKarte);
let bruecke: LagekarteBruecke;
let anderesGeraet: ReturnType<typeof lagekarteGeraet>;

function karteKnopfZeigen(): void {
  const tab = bruecke.tabs[0];
  btnKarte.classList.toggle('wartet', !LAGEKARTE_VORHANDEN);
  btnKarteEins.classList.toggle('wartet', !LAGEKARTE_VORHANDEN);
  $('#btn-verbinden').classList.toggle('wartet', !LAGEKARTE_VORHANDEN);
  btnKarte.title = !LAGEKARTE_VORHANDEN
    ? NOCH_NICHT
    : tab
      ? `Die Lagekarte ist bereits geöffnet${tab.einsatz ? ` („${tab.einsatz}“)` : ''} – die Schadenkonten gehen in diesen Tab.`
      : 'Übergibt alle Schadenkonten mit Inhalt; öffnet die Lagekarte in einem neuen Tab.';
}

function karteNeuerTab(): void {
  // Fenster direkt im Klick öffnen, sonst blockiert der Browser das Pop-up.
  // Der feste Fenstername sorgt dafür, dass ein von hier geöffneter Tab wiederverwendet wird.
  const w = window.open(LAGEKARTE_ADRESSE + '#schadenkonten-empfang', LAGEKARTE_FENSTER);
  if (!w) {
    melde('Die Lagekarte konnte nicht geöffnet werden (Pop-up blockiert?). Alternativ „Sicherung als Datei“ speichern und dort über „⤒ Einlesen“ übernehmen.', 10000);
    return;
  }
  const daten = lagekarteDaten();
  void mitKnopf(karteKnopf(), async () => {
    melde('Lagekarte wird geöffnet …', 30000);
    const r = await anLagekarteUebergeben(w, Promise.resolve(daten));
    melde((r.ok ? '✓ ' : '⚠ ') + r.text, 8000);
  });
}

function karteUebergeben(aufDiesemGeraet = false): void {
  if (!LAGEKARTE_VORHANDEN) {
    melde(NOCH_NICHT, 8000);
    return;
  }
  const daten = lagekarteDaten();
  if (!daten.anzahl) {
    melde(nurDieses ? 'Das Schadenkonto ist noch leer.' : 'Es gibt noch keine Schadenkonten mit Inhalt.', 6000);
    return;
  }
  if (anderesGeraet.gekoppelt && !aufDiesemGeraet) {
    void mitKnopf(karteKnopf(), () => anderesGeraet.uebergeben(() => lagekarteDaten().bytes));
    return;
  }
  if (!bruecke.vorhanden) {
    karteNeuerTab();
    return;
  }
  void mitKnopf(karteKnopf(), async () => {
    melde(`${anzahlText(daten.anzahl)} ${daten.anzahl === 1 ? 'wird' : 'werden'} an die geöffnete Lagekarte übergeben …`, 10000);
    const r = await bruecke.senden(daten.bytes);
    if (r) {
      melde((r.ok ? '✓ ' : '⚠ ') + r.text + (r.ok ? ' Die Lagekarte ist bereits in einem Tab geöffnet – bitte dorthin wechseln.' : ''), 10000);
      return;
    }
    melde('Die Lagekarte ist nicht mehr geöffnet. Bitte noch einmal „→ An Lagekarte übergeben“ tippen – sie öffnet sich dann neu.', 8000);
  });
}

function lagekarteVerdrahten(): void {
  btnKarte = $<HTMLButtonElement>('#btn-lagekarte');
  btnKarteEins = $<HTMLButtonElement>('#btn-lagekarte-eins');
  bruecke = new LagekarteBruecke(() => karteKnopfZeigen());
  anderesGeraet = lagekarteGeraet({ app: 'schadenkonten', melden: melde, lokal: () => karteUebergeben(true) });
  btnKarte.addEventListener('click', () => {
    nurDieses = false;
    karteUebergeben();
  });
  btnKarteEins.addEventListener('click', () => {
    nurDieses = true;
    karteUebergeben();
  });
  karteKnopfZeigen();
}

// ---------- Aufruf über Link ----------
async function linkUebernehmen(): Promise<boolean> {
  if (/^#b=[A-Za-z0-9_-]+/.test(location.hash)) {
    const hash = location.hash;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      uebernehmenUndZeigen(await ausLinkLesen(hash), 'Sicherung aus QR-Code');
      return true;
    } catch (e) {
      console.error(e);
      melde('Der Link konnte nicht gelesen werden.', 6000);
      return false;
    }
  }
  const daten = location.hash.match(/^#k=([A-Za-z0-9_-]+)/)?.[1];
  if (!daten) return false;
  history.replaceState(null, '', location.pathname + location.search);
  let k: Schadenkonto;
  try {
    k = await dekodieren(daten);
  } catch (e) {
    console.error(e);
    melde('Der Link konnte nicht gelesen werden.', 6000);
    return false;
  }
  const vorhanden = k.id ? speicher.hole(k.id) : null;
  if (vorhanden) {
    if (JSON.stringify(kompakt(vorhanden)) === JSON.stringify(kompakt(k))) {
      oeffne(vorhanden);
      melde('Schadenkonto geöffnet.');
      return true;
    }
    const ersetzen = confirm(
      `Schadenkonto Nr. ${k.nr} ist auf diesem Gerät schon in einer anderen Fassung gespeichert.\n\nOK = lokale Fassung durch den Link ersetzen\nAbbrechen = Link als Kopie speichern`
    );
    if (!ersetzen) k.id = speicher.neueId();
  }
  if (!k.id) k.id = speicher.neueId();
  k.erstellt ??= new Date().toISOString();
  speicher.speichere(k);
  oeffne(k);
  melde('Schadenkonto aus Link übernommen.');
  return true;
}

// ---------- Start ----------
function verdrahten(): void {
  lagekarteVerdrahten();
  $('#btn-neu').addEventListener('click', neu);
  $('#btn-start').addEventListener('click', startseite);
  $('#btn-liste').addEventListener('click', () => document.body.classList.toggle('liste-offen'));
  $('#konten').addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest<HTMLButtonElement>('button[data-id]') : null;
    const k = b?.dataset.id ? speicher.hole(b.dataset.id) : null;
    if (k) oeffne(k);
  });

  const kopffelder: ReadonlyArray<readonly [string, 'nr' | 'st' | 'el' | 'fm']> = [
    ['#f-nr', 'nr'],
    ['#f-st', 'st'],
    ['#f-el', 'el'],
    ['#f-fm', 'fm'],
  ];
  for (const [sel, feld] of kopffelder) {
    $<HTMLInputElement | HTMLTextAreaElement>(sel).addEventListener('input', (ev) => {
      if (!aktuell) return;
      aktuell[feld] = (ev.target as HTMLInputElement | HTMLTextAreaElement).value;
      geaendert();
    });
  }

  for (const sp of SPALTEN) {
    const ol = $('#liste-' + sp);
    ol.addEventListener('input', onEintragEingabe);
    ol.addEventListener('click', onEintragKlick);
  }
  document.querySelectorAll<HTMLButtonElement>('[data-hinzu]').forEach((b) =>
    b.addEventListener('click', () => {
      const sp = b.dataset.hinzu;
      if (istSpalte(sp)) void waehleZeichen(sp, null);
    })
  );

  inp('#z-suche').addEventListener('input', entprellt(zeigeZeichen, 120));
  $('#z-kategorie').addEventListener('change', () => void zeigeZeichen());
  $('#z-raster').addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest<HTMLButtonElement>('button[data-id]') : null;
    if (b?.dataset.id) zeichenGewaehlt(b.dataset.id);
  });

  $('#btn-pdf').addEventListener('click', () => aktuell && void pdf([aktuell]));
  $('#btn-alle-pdf').addEventListener('click', () => {
    sichern();
    void pdf(speicher.alle().sort(nachNummer));
  });
  $('#btn-drucken').addEventListener('click', () => void drucken());
  $('#btn-teilen').addEventListener('click', () => void teilen());
  $('#btn-link-kopieren').addEventListener('click', async () => {
    const feld = $<HTMLTextAreaElement>('#link');
    try {
      await navigator.clipboard.writeText(feld.value);
    } catch {
      feld.select();
      document.execCommand('copy');
    }
    melde('Link kopiert.');
  });
  $('#btn-teilen-nativ').addEventListener('click', () => {
    navigator
      .share({ title: 'Schadenkonto ' + (aktuell?.nr ?? ''), url: $<HTMLTextAreaElement>('#link').value })
      .catch(() => undefined);
  });
  $('#btn-qr-png').addEventListener('click', () => void qrPng());
  $('#btn-kopie').addEventListener('click', () => {
    if (!aktuell) return;
    const k: Schadenkonto = structuredClone(aktuell);
    k.id = speicher.neueId();
    k.nr = speicher.naechsteNummer();
    k.erstellt = new Date().toISOString();
    speicher.speichere(k);
    oeffne(k);
    melde('Kopie als Nr. ' + k.nr + ' angelegt.');
  });
  $('#btn-loeschen').addEventListener('click', () => {
    if (!aktuell || !confirm(`Schadenkonto Nr. ${aktuell.nr} endgültig löschen?`)) return;
    ungespeichert = null;
    speicher.loesche(aktuell.id);
    aktuell = null;
    const letztes = speicher.alle().pop();
    if (letztes) oeffne(letztes);
    else neu();
  });
  $('#btn-sicherung').addEventListener('click', () => {
    sicherungSpeichern();
    melde('Sicherung gespeichert.');
  });
  $('#start-btn-sicherung').addEventListener('click', () => {
    sicherungSpeichern();
    $('#start-gesichert').hidden = false;
  });
  $('#start-btn-pdf').addEventListener('click', () => {
    sichern();
    void pdf(speicher.alle().filter((k) => !istLeer(k)).sort(nachNummer));
  });
  $('#start-btn-abbrechen').addEventListener('click', () => $<HTMLDialogElement>('#dlg-start').close());
  $('#start-btn-loeschen').addEventListener('click', neuBeginnen);
  inp('#datei-import').addEventListener('change', async (ev) => {
    const feld = ev.target as HTMLInputElement;
    const datei = feld.files?.[0];
    feld.value = '';
    if (!datei) return;
    try {
      const istPdf = /\.pdf$/i.test(datei.name) || datei.type === 'application/pdf';
      const text = istPdf ? await datenAuslesen(await datei.arrayBuffer(), PDF_DATEN_KONTEN) : await datei.text();
      if (text === null) throw new Error('Diese PDF enthält keine Daten. Einlesen lassen sich nur PDFs aus „PDF exportieren“ und „Alle als PDF“ ab dem 17.12.2026.');
      const o: unknown = JSON.parse(text);
      const roh = Array.isArray(o) ? o : o && typeof o === 'object' ? (o as { konten?: unknown }).konten : null;
      if (!Array.isArray(roh)) throw new Error('Keine Schadenkonten in der Datei gefunden.');
      uebernehmenUndZeigen(roh.map(normalisieren).filter((k): k is Schadenkonto => !!k), istPdf ? 'PDF eingelesen' : 'Sicherung eingelesen');
    } catch (e) {
      melde('Datei konnte nicht gelesen werden: ' + fehlerText(e), 6000);
    }
  });

  // Sicherung als QR-Code
  $('#btn-sicherung-qr').addEventListener('click', () => void sicherungAlsQr());
  $('#start-btn-sicherung-qr').addEventListener('click', () => {
    $<HTMLDialogElement>('#dlg-start').close();
    void sicherungAlsQr();
  });
  $('#qrs-zurueck').addEventListener('click', () => {
    qrsIndex = Math.max(0, qrsIndex - 1);
    zeigeQrs();
  });
  $('#qrs-weiter').addEventListener('click', () => {
    qrsIndex = Math.min(qrsCodes.length - 1, qrsIndex + 1);
    zeigeQrs();
  });
  $('#qrs-png').addEventListener('click', () => {
    const c = qrsCodes[qrsIndex];
    if (c) void qrPngSpeichern(c.link, `Schadenkonten_Sicherung_${zeitstempel()}_Code-${qrsIndex + 1}-von-${qrsCodes.length}.png`);
  });
  $('#qrs-pdf').addEventListener('click', async () => {
    const doc = await qrSicherungPdf(qrsCodes);
    herunterladen(doc.output('blob'), `Schadenkonten_Sicherung_${zeitstempel()}_QR.pdf`);
  });

  // QR-Code einlesen
  $('#btn-qr-lesen').addEventListener('click', qrLeserOeffnen);
  $('#qrl-kamera-btn').addEventListener('click', () => void kameraUmschalten());
  inp('#qrl-datei').addEventListener('change', async (ev) => {
    const feld = ev.target as HTMLInputElement;
    const dateien = [...(feld.files ?? [])];
    feld.value = '';
    let ohneCode = 0;
    for (const d of dateien) {
      try {
        const text = await codeAusDatei(d);
        if (!text || !(await qrTextVerarbeiten(text))) ohneCode++;
      } catch {
        ohneCode++;
      }
    }
    if (ohneCode) qrStatus(`In ${ohneCode === 1 ? 'einem Bild' : `${ohneCode} Bildern`} wurde kein Schadenkonto-QR-Code gefunden.`, true);
  });
  $('#qrl-abbrechen').addEventListener('click', () => $<HTMLDialogElement>('#dlg-qr-lesen').close());
  $('#qrl-uebernehmen').addEventListener('click', () => {
    const konten = [...qrGefunden.values()];
    $<HTMLDialogElement>('#dlg-qr-lesen').close();
    if (konten.length) uebernehmenUndZeigen(konten, 'QR-Code eingelesen');
  });
  $('#dlg-qr-lesen').addEventListener('close', () => {
    kamera?.stoppen();
    $('#qrl-kamera').hidden = true;
  });

  const qrOpt = inp('#opt-qr-pdf');
  // Standard: QR-Code an (gespeicherte Wahl des Nutzers hat Vorrang)
  qrOpt.checked = localStorage.getItem('tz-schadenkonten-qr-pdf') !== '0';
  qrOpt.addEventListener('change', () => localStorage.setItem('tz-schadenkonten-qr-pdf', qrOpt.checked ? '1' : '0'));
  window.addEventListener('hashchange', () => void linkUebernehmen());
  // beim Schließen/Wechseln des Tabs nichts verlieren
  window.addEventListener('pagehide', sichern);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') sichern();
  });
}

async function start(): Promise<void> {
  verdrahten();
  await Promise.all([
    ladeKatalog(),
    document.fonts.load("700 12px 'Roboto Slab'"),
    document.fonts.load("400 12px 'Roboto Slab'"),
  ]);
  if (!(await linkUebernehmen())) {
    const zuletzt = speicher.alle().sort((a, b) => (b.geaendert ?? '').localeCompare(a.geaendert ?? ''))[0];
    if (zuletzt) oeffne(zuletzt);
    else neu();
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => undefined);
  }
}

void start();
