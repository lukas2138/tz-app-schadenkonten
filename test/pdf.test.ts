import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { datenAuslesen, datenEinbetten } from '../src/pdfdaten';

const NAME = 'tz-schadenkonten.json';

describe('Daten in der PDF', () => {
  it('kommen unverändert zurück', async () => {
    const json = JSON.stringify({ format: 'tz-schadenkonten', version: 1, konten: [{ id: 'a', nr: '1', st: 'Musterstraße 12', el: 'Führerin Ä' }] });
    const d = await PDFDocument.create();
    d.addPage();
    await datenEinbetten(d, json, new Date(), NAME);
    expect(await datenAuslesen(await d.save(), NAME)).toBe(json);
  });
  it('PDF ohne Daten und beschädigte Dateien ergeben null', async () => {
    const d = await PDFDocument.create();
    d.addPage();
    expect(await datenAuslesen(await d.save(), NAME)).toBeNull();
    expect(await datenAuslesen(new Uint8Array([1, 2, 3]), NAME)).toBeNull();
  });
});
