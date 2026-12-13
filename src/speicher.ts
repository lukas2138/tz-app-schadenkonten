// Lokale Ablage im Browser (localStorage). Nichts verlässt das Gerät.

import { normalisieren, type Schadenkonto } from './typen';

const SCHLUESSEL = 'tz-schadenkonten-v1';

export function neueId(): string {
  return crypto.randomUUID ? crypto.randomUUID().slice(0, 13) : Math.random().toString(36).slice(2, 15);
}

export function alle(): Schadenkonto[] {
  try {
    const roh: unknown = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '[]');
    if (!Array.isArray(roh)) return [];
    return roh.map(normalisieren).filter((k): k is Schadenkonto => !!k && !!k.id);
  } catch {
    return [];
  }
}

function schreibe(liste: Schadenkonto[]): void {
  localStorage.setItem(SCHLUESSEL, JSON.stringify(liste));
}

export function hole(id: string): Schadenkonto | null {
  return alle().find((k) => k.id === id) ?? null;
}

export function speichere(k: Schadenkonto): void {
  const liste = alle();
  k.geaendert = new Date().toISOString();
  const i = liste.findIndex((e) => e.id === k.id);
  if (i >= 0) liste[i] = k;
  else liste.push(k);
  schreibe(liste);
}

export function loesche(id: string): void {
  schreibe(alle().filter((k) => k.id !== id));
}

/** Löscht alle lokal gespeicherten Schadenkonten. */
export function alleLoeschen(): void {
  schreibe([]);
}

export function naechsteNummer(): string {
  const zahlen = alle()
    .map((k) => parseInt(k.nr.replace(/\D+/g, ''), 10))
    .filter((n) => !Number.isNaN(n));
  return String(zahlen.length ? Math.max(...zahlen) + 1 : 1);
}

export function leer(nr: string): Schadenkonto {
  return { id: neueId(), nr, st: '', el: '', fm: '', s: [], k: [], erstellt: new Date().toISOString() };
}

export function sicherungJson(): string {
  return JSON.stringify(
    { format: 'tz-schadenkonten', version: 1, exportiert: new Date().toISOString(), konten: alle() },
    null,
    2
  );
}

export interface Uebernahme {
  neu: number;
  ersetzt: number;
}

/**
 * Übernimmt Schadenkonten: gleiche Kennung → vorhandenes wird wiederhergestellt (ersetzt),
 * sonst zusätzlich angelegt.
 */
export function uebernehmen(konten: Schadenkonto[]): Uebernahme {
  const liste = alle();
  let neu = 0;
  let ersetzt = 0;
  for (const k of konten) {
    if (!k.id) k.id = neueId();
    k.erstellt ??= new Date().toISOString();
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

export function sicherungEinlesen(text: string): Uebernahme {
  const o: unknown = JSON.parse(text);
  const roh = Array.isArray(o) ? o : o && typeof o === 'object' ? (o as { konten?: unknown }).konten : null;
  if (!Array.isArray(roh)) throw new Error('Keine Schadenkonten in der Datei gefunden.');
  return uebernehmen(roh.map(normalisieren).filter((k): k is Schadenkonto => !!k));
}
