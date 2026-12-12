// Kodiert ein Schadenkonto vollständig in den Link (#k=…).
// Der Teil hinter „#“ wird vom Browser nicht an den Server geschickt – die Daten bleiben beim Nutzer.

const VERSION = 1;

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function vonB64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}

async function strom(bytes, transform) {
  const s = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Nur die Inhaltsfelder – ohne lokale Verwaltungsdaten. */
export function kompakt(k) {
  const o = { v: VERSION, id: k.id, nr: k.nr || '', st: k.st || '', el: k.el || '', fm: k.fm || '' };
  o.s = (k.s || []).map((e) => sauber({ z: e.z, n: e.n, t: e.t }));
  o.k = (k.k || []).map((e) => sauber({ z: e.z, n: e.n, t: e.t, f: e.f, st: leereStaerke(e.st) ? undefined : e.st }));
  return o;
}

function leereStaerke(st) {
  return !st || st.every((v) => v === '' || v == null);
}

function sauber(o) {
  for (const key of Object.keys(o)) if (o[key] === '' || o[key] == null) delete o[key];
  return o;
}

export async function kodieren(k) {
  const json = new TextEncoder().encode(JSON.stringify(kompakt(k)));
  const z = await strom(json, new CompressionStream('deflate-raw'));
  return b64url(z);
}

export async function dekodieren(str) {
  const z = vonB64url(str);
  const json = await strom(z, new DecompressionStream('deflate-raw'));
  const o = JSON.parse(new TextDecoder().decode(json));
  if (!o || typeof o !== 'object' || o.v !== VERSION) throw new Error('Unbekanntes Datenformat');
  return {
    id: typeof o.id === 'string' ? o.id : undefined,
    nr: String(o.nr ?? ''),
    st: String(o.st ?? ''),
    el: String(o.el ?? ''),
    fm: String(o.fm ?? ''),
    s: Array.isArray(o.s) ? o.s.map((e) => ({ z: str0(e.z), n: str0(e.n), t: str0(e.t) })) : [],
    k: Array.isArray(o.k)
      ? o.k.map((e) => ({
          z: str0(e.z),
          n: str0(e.n),
          t: str0(e.t),
          f: str0(e.f),
          st: Array.isArray(e.st) ? [0, 1, 2].map((i) => str0(e.st[i])) : ['', '', ''],
        }))
      : [],
  };
}

function str0(v) {
  return v == null ? '' : String(v);
}

export async function linkFuer(k) {
  const basis = location.origin + location.pathname;
  return basis + '#k=' + (await kodieren(k));
}
