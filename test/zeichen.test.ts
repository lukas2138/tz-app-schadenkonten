// Zeichenkatalog und Dateien müssen zusammenpassen; entfallene Einheiten dürfen beim Aktualisieren nicht zurückkommen.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ordner = resolve(import.meta.dirname, '../public/zeichen');
const katalog = JSON.parse(readFileSync(resolve(ordner, 'index.json'), 'utf8')) as { id: string }[];

describe('Taktische Zeichen', () => {
  it('zu jedem Eintrag gibt es genau eine Datei', () => {
    expect(katalog.filter((z) => !existsSync(resolve(ordner, z.id + '.svg')))).toEqual([]);
    expect(readdirSync(ordner, { recursive: true }).filter((d) => String(d).endsWith('.svg'))).toHaveLength(katalog.length);
  });
  it('ohne 1. und 2. Bergungsgruppe und deren Führungskräfte', () => {
    expect(katalog.filter((z) => /\/[12]\._Bergungsgruppe|_B_[12]$/.test(z.id))).toEqual([]);
    expect(katalog.some((z) => z.id === 'THW_Einheiten/Bergungsgruppe')).toBe(true);
  });
});
