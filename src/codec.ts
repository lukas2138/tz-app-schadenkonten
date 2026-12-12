// Kodiert ein Schadenkonto vollständig in den Link (#k=…).
// Der Teil hinter „#“ wird vom Browser nicht an den Server geschickt – die Daten bleiben beim Nutzer.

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

async function strom(bytes: Uint8Array, transform: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const s = new Blob([bytes as BlobPart]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(s).arrayBuffer());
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

export async function kodieren(k: Schadenkonto): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(kompakt(k)));
  return b64url(await strom(json, new CompressionStream('deflate-raw')));
}

export async function dekodieren(str: string): Promise<Schadenkonto> {
  const json = await strom(vonB64url(str), new DecompressionStream('deflate-raw'));
  const o: unknown = JSON.parse(new TextDecoder().decode(json));
  if (!o || typeof o !== 'object' || (o as { v?: unknown }).v !== VERSION) throw new Error('Unbekanntes Datenformat');
  const k = normalisieren(o);
  if (!k) throw new Error('Ungültige Daten');
  return k;
}

export async function linkFuer(k: Schadenkonto): Promise<string> {
  return location.origin + location.pathname + '#k=' + (await kodieren(k));
}
