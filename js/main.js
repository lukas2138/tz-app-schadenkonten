import * as speicher from './speicher.js';
import { blattSvg, staerkeTeile } from './blatt.js';
import { dekodieren, linkFuer, kompakt } from './codec.js';
import { pdfErzeugen, dateiName, herunterladen, qrSvg } from './export.js';
import {
  ladeKatalog, zeichenUrl, zeichenName, kategorieName, kategorienFuer, istEinheit, zeichenErlaubt,
} from './zeichen.js';

const $ = (s) => document.querySelector(s);
let aktuell = null;
let wahlZiel = null; // { spalte: 's'|'k', index?: number }

// ---------- Hilfen ----------
function melde(text, ms = 2600) {
  const m = $('#meldung');
  m.textContent = text;
  m.classList.add('sichtbar');
  clearTimeout(melde.t);
  melde.t = setTimeout(() => m.classList.remove('sichtbar'), ms);
}

function entprellt(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- Liste ----------
function zeigeListe() {
  const ul = $('#konten');
  const liste = speicher.alle().sort((a, b) => {
    const na = parseInt(a.nr, 10), nb = parseInt(b.nr, 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return String(a.nr).localeCompare(String(b.nr), 'de', { numeric: true });
  });
  ul.innerHTML = liste.length
    ? liste
        .map(
          (k) => `<li><button class="eintrag-liste${aktuell && k.id === aktuell.id ? ' aktiv' : ''}" data-id="${esc(k.id)}">
            <span class="kreis">${esc(k.nr || '–')}</span>
            <span class="liste-text"><strong>${esc((k.st || '').split('\n')[0] || 'ohne Schadenstelle')}</strong>
            <small>${(k.s || []).length} Schäden · ${(k.k || []).length} Kräfte</small></span></button></li>`
        )
        .join('')
    : '<li class="leer">Noch keine Schadenkonten.</li>';
}

function oeffne(k) {
  aktuell = k;
  $('#f-nr').value = k.nr || '';
  $('#f-st').value = k.st || '';
  $('#f-el').value = k.el || '';
  $('#f-fm').value = k.fm || '';
  zeigeEintraege();
  zeigeListe();
  vorschau();
  document.body.classList.remove('liste-offen');
}

function istLeer(k) {
  return !k.st && !k.el && !k.fm && !(k.s || []).length && !(k.k || []).length;
}

/** Startseite: ein leeres Schadenkonto öffnen (vorhandenes leeres wiederverwenden). */
function startseite() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  history.replaceState(null, '', location.pathname + location.search);
  const leeres = speicher.alle().filter(istLeer).pop();
  if (leeres) oeffne(leeres);
  else neu();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $('#f-st').focus({ preventScroll: true });
}

function neu() {
  const k = speicher.leer(speicher.naechsteNummer());
  speicher.speichere(k);
  oeffne(k);
  $('#f-st').focus();
}

const speichernSpaeter = entprellt(() => {
  if (!aktuell) return;
  speicher.speichere(aktuell);
  zeigeListe();
}, 300);

const vorschau = entprellt(async () => {
  if (!aktuell) return;
  const { svg, ueberlauf } = await blattSvg(aktuell);
  $('#blatt').innerHTML = svg;
  $('#warnung').hidden = !ueberlauf;
}, 120);

function geaendert() {
  speichernSpaeter();
  vorschau();
}

// ---------- Einträge ----------
function zeigeEintraege() {
  for (const spalte of ['s', 'k']) {
    const ol = $('#liste-' + spalte);
    const eintraege = aktuell[spalte] || [];
    ol.innerHTML = eintraege.length
      ? eintraege.map((e, i) => eintragHtml(spalte, e, i, eintraege.length)).join('')
      : `<li class="leer">Noch keine Einträge – „+ Zeichen“ wählen.</li>`;
  }
}

function eintragHtml(spalte, e, i, n) {
  const st = e.st || ['', '', ''];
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

function staerkeHtml(st) {
  const t = staerkeTeile(st);
  return t ? `${esc(t.vorn)}<u>${esc(t.gesamt)}</u>` : '';
}

function eintragAus(el) {
  const li = el.closest('.eintrag');
  if (!li) return null;
  return { li, spalte: li.dataset.spalte, i: Number(li.dataset.i) };
}

function onEintragEingabe(ev) {
  const z = eintragAus(ev.target);
  if (!z) return;
  const e = aktuell[z.spalte][z.i];
  if (ev.target.dataset.feld) e[ev.target.dataset.feld] = ev.target.value;
  if (ev.target.dataset.st) {
    e.st = e.st || ['', '', ''];
    e.st[Number(ev.target.dataset.st)] = ev.target.value.replace(/\D+/g, '');
    if (ev.target.value !== e.st[Number(ev.target.dataset.st)]) ev.target.value = e.st[Number(ev.target.dataset.st)];
    z.li.querySelector('output').innerHTML = staerkeHtml(e.st);
  }
  geaendert();
}

function onEintragKlick(ev) {
  const b = ev.target.closest('button[data-aktion]');
  if (!b) return;
  const z = eintragAus(b);
  const l = aktuell[z.spalte];
  switch (b.dataset.aktion) {
    case 'wechseln':
      return waehleZeichen(z.spalte, z.i);
    case 'hoch':
      [l[z.i - 1], l[z.i]] = [l[z.i], l[z.i - 1]];
      break;
    case 'runter':
      [l[z.i + 1], l[z.i]] = [l[z.i], l[z.i + 1]];
      break;
    case 'weg':
      l.splice(z.i, 1);
      break;
  }
  zeigeEintraege();
  geaendert();
}

// ---------- Zeichenauswahl ----------
async function waehleZeichen(spalte, index) {
  wahlZiel = { spalte, index };
  const katalog = await ladeKatalog();
  const sel = $('#z-kategorie');
  const alleKat = [...new Set(katalog.map((z) => z.k))];
  const { oben, weitere } = kategorienFuer(spalte, alleKat);
  wahlZiel.erlaubt = [...oben, ...weitere];
  const opt = (k) => `<option value="${esc(k)}">${esc(kategorieName(k, spalte))}</option>`;
  sel.innerHTML =
    `<option value="">Alle Kategorien</option>` +
    `<optgroup label="${spalte === 's' ? 'Für Schäden' : 'Für Kräfte'}">${oben.map(opt).join('')}</optgroup>` +
    (weitere.length ? `<optgroup label="Weitere">${weitere.map(opt).join('')}</optgroup>` : '');
  sel.value = oben[0] || '';
  $('#z-suche').value = '';
  zeigeZeichen();
  $('#dlg-zeichen').showModal();
  if (!matchMedia('(pointer: coarse)').matches) $('#z-suche').focus();
}

async function zeigeZeichen() {
  const katalog = await ladeKatalog();
  const kat = $('#z-kategorie').value;
  const q = $('#z-suche').value.trim().toLowerCase();
  const begriffe = q.split(/\s+/).filter(Boolean);
  const erlaubt = (wahlZiel && wahlZiel.erlaubt) || [];
  let treffer = katalog.filter((z) => {
    if (!erlaubt.includes(z.k) || !zeichenErlaubt(wahlZiel.spalte, z)) return false;
    if (kat && z.k !== kat && !q) return false;
    const heu = (z.n + ' ' + z.id).toLowerCase().replace(/[_/]/g, ' ');
    return begriffe.every((b) => heu.includes(b));
  });
  if (q) {
    const rang = (z) => {
      const n = z.n.toLowerCase();
      return (n === q ? 0 : n.startsWith(q) ? 1 : 2) * 2 + (kat && z.k !== kat ? 1 : 0);
    };
    treffer.sort((a, b) => rang(a) - rang(b));
  }
  treffer = treffer.slice(0, 400);
  $('#z-raster').innerHTML = treffer.length
    ? treffer
        .map(
          (z) => `<button class="zeichen-wahl" data-id="${esc(z.id)}" title="${esc(z.n)} (${esc(kategorieName(z.k, wahlZiel.spalte))})">
          <img src="${zeichenUrl(z.id)}" alt="" loading="lazy"><span>${esc(z.n)}</span></button>`
        )
        .join('')
    : '<p class="leer">Kein Zeichen gefunden.</p>';
}

function zeichenGewaehlt(id) {
  const { spalte, index } = wahlZiel;
  if (index == null) {
    const e = spalte === 'k' ? { z: id, n: '', t: '', st: ['', '', ''] } : { z: id, n: '', t: '' };
    aktuell[spalte].push(e);
  } else {
    aktuell[spalte][index].z = id;
  }
  $('#dlg-zeichen').close();
  zeigeEintraege();
  geaendert();
  const ol = $('#liste-' + spalte);
  const ziel = index == null ? ol.lastElementChild : ol.children[index];
  const inp = ziel && ziel.querySelector('input[data-feld="n"]');
  if (inp && !matchMedia('(pointer: coarse)').matches) inp.focus();
}

// ---------- Export / Teilen ----------
async function pdf(konten) {
  if (!window.jspdf) return melde('PDF-Bibliothek nicht geladen.');
  melde('PDF wird erzeugt …', 10000);
  try {
    const doc = await pdfErzeugen(konten, { qrImPdf: $('#opt-qr-pdf').checked });
    const name = konten.length === 1 ? dateiName(konten[0]) : 'Schadenkonten';
    herunterladen(doc.output('blob'), name + '.pdf');
    melde('PDF erstellt.');
  } catch (e) {
    console.error(e);
    melde('PDF-Export fehlgeschlagen: ' + e.message, 6000);
  }
}

async function drucken() {
  const { svg } = await blattSvg(aktuell);
  $('#druckblatt').innerHTML = svg;
  await document.fonts.ready;
  window.print();
}

async function teilen() {
  const link = await linkFuer(aktuell);
  $('#link').value = link;
  try {
    $('#qr').innerHTML = qrSvg(link);
  } catch (e) {
    $('#qr').innerHTML = '<p class="warnung">Für einen QR-Code ist das Schadenkonto zu umfangreich. Der Link funktioniert trotzdem.</p>';
  }
  $('#btn-teilen-nativ').hidden = !navigator.share;
  $('#dlg-teilen').showModal();
}

async function qrPng() {
  const svg = $('#qr svg');
  if (!svg) return;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: 'image/svg+xml' }));
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, 1024, 1024);
  URL.revokeObjectURL(url);
  c.toBlob((b) => herunterladen(b, dateiName(aktuell) + '_QR.png'), 'image/png');
}

// ---------- Aufruf über Link ----------
async function linkUebernehmen() {
  const m = location.hash.match(/^#k=([A-Za-z0-9_-]+)/);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  let k;
  try {
    k = await dekodieren(m[1]);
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
  k.erstellt = k.erstellt || new Date().toISOString();
  speicher.speichere(k);
  oeffne(k);
  melde('Schadenkonto aus Link übernommen.');
  return true;
}

// ---------- Start ----------
function verdrahten() {
  $('#btn-neu').addEventListener('click', neu);
  $('#btn-start').addEventListener('click', startseite);
  $('#btn-liste').addEventListener('click', () => document.body.classList.toggle('liste-offen'));
  $('#konten').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-id]');
    if (b) oeffne(speicher.hole(b.dataset.id));
  });

  for (const [id, feld] of [['#f-nr', 'nr'], ['#f-st', 'st'], ['#f-el', 'el'], ['#f-fm', 'fm']]) {
    $(id).addEventListener('input', (ev) => {
      aktuell[feld] = ev.target.value;
      geaendert();
    });
  }

  for (const sp of ['s', 'k']) {
    const ol = $('#liste-' + sp);
    ol.addEventListener('input', onEintragEingabe);
    ol.addEventListener('click', onEintragKlick);
  }
  document.querySelectorAll('[data-hinzu]').forEach((b) =>
    b.addEventListener('click', () => waehleZeichen(b.dataset.hinzu, null))
  );

  $('#z-suche').addEventListener('input', entprellt(zeigeZeichen, 120));
  $('#z-kategorie').addEventListener('change', zeigeZeichen);
  $('#z-raster').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-id]');
    if (b) zeichenGewaehlt(b.dataset.id);
  });

  $('#btn-pdf').addEventListener('click', () => pdf([aktuell]));
  $('#btn-alle-pdf').addEventListener('click', () => {
    const l = speicher.alle().sort((a, b) => String(a.nr).localeCompare(String(b.nr), 'de', { numeric: true }));
    if (l.length) pdf(l);
  });
  $('#btn-drucken').addEventListener('click', drucken);
  $('#btn-teilen').addEventListener('click', teilen);
  $('#btn-link-kopieren').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('#link').value);
      melde('Link kopiert.');
    } catch {
      $('#link').select();
      document.execCommand('copy');
      melde('Link kopiert.');
    }
  });
  $('#btn-teilen-nativ').addEventListener('click', () =>
    navigator.share({ title: 'Schadenkonto ' + (aktuell.nr || ''), url: $('#link').value }).catch(() => {})
  );
  $('#btn-qr-png').addEventListener('click', qrPng);
  $('#btn-kopie').addEventListener('click', () => {
    const k = JSON.parse(JSON.stringify(aktuell));
    k.id = speicher.neueId();
    k.nr = speicher.naechsteNummer();
    k.erstellt = new Date().toISOString();
    speicher.speichere(k);
    oeffne(k);
    melde('Kopie als Nr. ' + k.nr + ' angelegt.');
  });
  $('#btn-loeschen').addEventListener('click', () => {
    if (!confirm(`Schadenkonto Nr. ${aktuell.nr || ''} endgültig löschen?`)) return;
    speicher.loesche(aktuell.id);
    const rest = speicher.alle();
    if (rest.length) oeffne(rest[rest.length - 1]);
    else neu();
  });
  $('#btn-sicherung').addEventListener('click', () => {
    herunterladen(new Blob([speicher.sicherungJson()], { type: 'application/json' }),
      'Schadenkonten_Sicherung_' + new Date().toISOString().slice(0, 10) + '.json');
  });
  $('#datei-import').addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const { neu: n, ersetzt } = speicher.sicherungEinlesen(await f.text());
      melde(`${n} neu, ${ersetzt} ersetzt.`);
      zeigeListe();
      const a = aktuell && speicher.hole(aktuell.id);
      if (a) oeffne(a);
    } catch (e) {
      melde('Sicherung konnte nicht gelesen werden: ' + e.message, 6000);
    }
  });
  const merkQr = localStorage.getItem('tz-schadenkonten-qr-pdf') === '1';
  $('#opt-qr-pdf').checked = merkQr;
  $('#opt-qr-pdf').addEventListener('change', (e) =>
    localStorage.setItem('tz-schadenkonten-qr-pdf', e.target.checked ? '1' : '0')
  );
  window.addEventListener('hashchange', linkUebernehmen);
}

async function start() {
  verdrahten();
  await Promise.all([ladeKatalog(), document.fonts.load("700 12px 'Roboto Slab'"), document.fonts.load("400 12px 'Roboto Slab'")]);
  if (!(await linkUebernehmen())) {
    const l = speicher.alle();
    if (l.length) oeffne(l.sort((a, b) => String(b.geaendert || '').localeCompare(String(a.geaendert || '')))[0]);
    else neu();
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

start();
