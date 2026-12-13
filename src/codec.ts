// Kodiert Schadenkonten vollständig in den Link:
//   #k=…  ein Schadenkonto
//   #b=…  mehrere Schadenkonten (Sicherung als QR-Code)
// Der Teil hinter „#“ wird vom Browser nicht an den Server geschickt – die Daten bleiben beim Nutzer.

import { deflateSync, inflateSync, strToU8, strFromU8 } from 'fflate';
import { normalisieren, type Schadenkonto } from './typen';

const VERSION = 1;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function vonB64url(str: string): Uint8Array {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}

/** Leere Felder weglassen, damit Link und QR-Code kurz bleiben. */
function sauber<T extends Record<string, unknown>>(o: T): Partial<T> {
  const r: Partial<T> = {};
  for (const [key, v] of Object.entries(o)) {
    if (v === '' || v == null) continue;
    if (Array.isArray(v) && v.every((x) => x === '' || x == null)) continue;
    (r as Record<string, unknown>)[key] = v;
  }
  return r;
}

/** Nur die Inhaltsfelder – ohne lokale Verwaltungsdaten (erstellt/geändert). */
export function kompakt(k: Schadenkonto): Record<string, unknown> {
  return {
    v: VERSION,
    id: k.id,
    nr: k.nr,
    st: k.st,
    el: k.el,
    fm: k.fm,
    s: k.s.map((e) => sauber({ z: e.z, n: e.n, t: e.t })),
    k: k.k.map((e) => sauber({ z: e.z, n: e.n, t: e.t, f: e.f, st: e.st })),
  };
}

// Komprimierung mit fflate (raw deflate) statt CompressionStream: läuft in allen Browsern gleich
// (Firefox kennt „deflate-raw“ erst ab Version 113) und erzeugt dieselben Daten wie bisher –
// ältere Links und QR-Codes bleiben gültig.
async function packen(o: unknown): Promise<string> {
  return b64url(deflateSync(strToU8(JSON.stringify(o)), { level: 9 }));
}

async function entpacken(str: string): Promise<unknown> {
  return JSON.parse(strFromU8(inflateSync(vonB64url(str)))) as unknown;
}

function pruefen(o: unknown): Schadenkonto {
  if (!o || typeof o !== 'object' || (o as { v?: unknown }).v !== VERSION) throw new Error('Unbekanntes Datenformat');
  const k = normalisieren(o);
  if (!k) throw new Error('Ungültige Daten');
  return k;
}

export async function kodieren(k: Schadenkonto): Promise<string> {
  return packen(kompakt(k));
}

export async function dekodieren(str: string): Promise<Schadenkonto> {
  return pruefen(await entpacken(str));
}

const basis = (): string => location.origin + location.pathname;

export async function linkFuer(k: Schadenkonto): Promise<string> {
  return basis() + '#k=' + (await kodieren(k));
}

/** Link mit mehreren Schadenkonten (#b=). */
export async function sammelLinkFuer(konten: Schadenkonto[]): Promise<string> {
  return basis() + '#b=' + (await packen({ v: VERSION, b: konten.map(kompakt) }));
}

/** Höchstlänge eines Links pro QR-Code – darüber wird der Code zu dicht, um ihn vom Bildschirm sicher zu lesen. */
export const QR_MAX_LAENGE = 1300;

/**
 * Verteilt Schadenkonten auf möglichst wenige Sicherungs-Links, jeder höchstens QR_MAX_LAENGE Zeichen.
 * Ein einzelnes Schadenkonto, das allein schon länger ist, bekommt einen eigenen Link.
 */
export async function sicherungsLinks(konten: Schadenkonto[]): Promise<{ link: string; anzahl: number }[]> {
  const ergebnis: { link: string; anzahl: number }[] = [];
  let gruppe: Schadenkonto[] = [];
  let gruppenLink = '';
  for (const k of konten) {
    const probe = await sammelLinkFuer([...gruppe, k]);
    if (!gruppe.length || probe.length <= QR_MAX_LAENGE) {
      gruppe.push(k);
      gruppenLink = probe;
    } else {
      ergebnis.push({ link: gruppenLink, anzahl: gruppe.length });
      gruppe = [k];
      gruppenLink = await sammelLinkFuer(gruppe);
    }
  }
  if (gruppe.length) ergebnis.push({ link: gruppenLink, anzahl: gruppe.length });
  return ergebnis;
}

/**
 * Liest Schadenkonten aus einem Link oder QR-Code-Inhalt (#k= oder #b=).
 * Die Herkunft der Adresse spielt keine Rolle – alle Daten stehen im Link selbst.
 */
export async function ausLinkLesen(text: string): Promise<Schadenkonto[]> {
  const m = text.trim().match(/#([kb])=([A-Za-z0-9_-]+)/);
  if (!m || !m[1] || !m[2]) throw new Error('Kein Schadenkonto-Code');
  if (m[1] === 'k') return [await dekodieren(m[2])];
  const o = await entpacken(m[2]);
  if (!o || typeof o !== 'object' || (o as { v?: unknown }).v !== VERSION) throw new Error('Unbekanntes Datenformat');
  const b = (o as { b?: unknown }).b;
  if (!Array.isArray(b)) throw new Error('Ungültige Daten');
  return b.map(pruefen);
}
