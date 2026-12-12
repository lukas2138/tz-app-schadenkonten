// Lokale Ablage im Browser (localStorage). Nichts verlässt das Gerät.

const SCHLUESSEL = 'tz-schadenkonten-v1';

export function neueId() {
  if (crypto.randomUUID) return crypto.randomUUID().slice(0, 13);
  return Math.random().toString(36).slice(2, 15);
}

export function alle() {
  try {
    const l = JSON.parse(localStorage.getItem(SCHLUESSEL) || '[]');
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

function schreibe(liste) {
  localStorage.setItem(SCHLUESSEL, JSON.stringify(liste));
}

export function hole(id) {
  return alle().find((k) => k.id === id) || null;
}

export function speichere(k) {
  const liste = alle();
  k.geaendert = new Date().toISOString();
  const i = liste.findIndex((e) => e.id === k.id);
  if (i >= 0) liste[i] = k;
  else liste.push(k);
  schreibe(liste);
}

export function loesche(id) {
  schreibe(alle().filter((k) => k.id !== id));
}

export function naechsteNummer() {
  const zahlen = alle()
    .map((k) => parseInt(String(k.nr).replace(/\D+/g, ''), 10))
    .filter((n) => !Number.isNaN(n));
  return String(zahlen.length ? Math.max(...zahlen) + 1 : 1);
}

export function leer(nr) {
  return { id: neueId(), nr, st: '', el: '', fm: '', s: [], k: [], erstellt: new Date().toISOString() };
}

export function sicherungJson() {
  return JSON.stringify({ format: 'tz-schadenkonten', version: 1, exportiert: new Date().toISOString(), konten: alle() }, null, 2);
}

export function sicherungEinlesen(text) {
  const o = JSON.parse(text);
  const konten = Array.isArray(o) ? o : o && Array.isArray(o.konten) ? o.konten : null;
  if (!konten) throw new Error('Keine Schadenkonten in der Datei gefunden.');
  const liste = alle();
  let neu = 0, ersetzt = 0;
  for (const k of konten) {
    if (!k || typeof k !== 'object') continue;
    if (!k.id) k.id = neueId();
    const i = liste.findIndex((e) => e.id === k.id);
    if (i >= 0) {
      liste[i] = k;
      ersetzt++;
    } else {
      liste.push(k);
      neu++;
    }
  }
  schreibe(liste);
  return { neu, ersetzt };
}
