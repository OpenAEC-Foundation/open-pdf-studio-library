import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateParametricJson } from '../scripts/validate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COLLECTIONS = join(ROOT, 'collections');

function loadJson(p) {
  return JSON.parse(readFileSync(p, 'utf8'));
}

function steelCollections() {
  return readdirSync(COLLECTIONS).filter(dir => {
    const p = join(COLLECTIONS, dir, 'collection.json');
    if (!existsSync(p)) return false;
    const c = loadJson(p);
    // *-drafting-parametric-collecties zijn nog 'planned' zonder content.
    return c.types.includes('parametric') && c.status === 'available';
  });
}

function findSize(catalog, familyId, designation) {
  const fam = catalog.families.find(f => f.id === familyId);
  assert.ok(fam, `familie ${familyId} ontbreekt`);
  const row = fam.sizes.find(s => s[0] === designation);
  assert.ok(row, `maat ${designation} ontbreekt in ${familyId}`);
  return row;
}

test('every parametric collection ships a valid steel-sections catalog', () => {
  const dirs = steelCollections();
  assert.ok(dirs.length >= 10, `verwacht >= 10 parametrische collecties, kreeg ${dirs.length}`);
  for (const dir of dirs) {
    const p = join(COLLECTIONS, dir, 'parametric.json');
    assert.ok(existsSync(p), `${dir}: parametric.json ontbreekt`);
    assert.deepEqual(validateParametricJson(loadJson(p), dir), []);
  }
});

test('good catalog passes, broken catalogs are rejected', () => {
  const good = {
    format: 'steel-sections',
    formatVersion: 1,
    units: 'mm',
    label: { en: 'Test steel' },
    families: [{
      id: 'test',
      name: { en: 'Test' },
      shape: 'i',
      columns: ['designation', 'h', 'b', 'tw', 'tf', 'r'],
      defaultSize: 'T 100',
      sizes: [['T 100', 100, 100, 6, 8, 10]]
    }]
  };
  assert.deepEqual(validateParametricJson(good, 't'), []);

  const clone = () => JSON.parse(JSON.stringify(good));
  let bad = clone(); bad.format = 'other';
  assert.ok(validateParametricJson(bad, 't').length > 0, 'onbekend format');
  bad = clone(); bad.families[0].columns = ['designation', 'h', 'b', 't'];
  assert.ok(validateParametricJson(bad, 't').length > 0, 'kolommen passen niet bij vorm');
  bad = clone(); bad.families[0].sizes = [['T 100', 100, 100, 6]];
  assert.ok(validateParametricJson(bad, 't').length > 0, 'rijlengte fout');
  bad = clone(); bad.families[0].sizes = [['T 100', 100, 100, 120, 8, 10]];
  assert.ok(validateParametricJson(bad, 't').length > 0, 'tw >= b afgekeurd');
  bad = clone(); bad.families[0].defaultSize = 'T 999';
  assert.ok(validateParametricJson(bad, 't').length > 0, 'defaultSize moet bestaan');
  bad = clone(); bad.families[0].sizes = [['T 100', 100, -5, 6, 8, 10]];
  assert.ok(validateParametricJson(bad, 't').length > 0, 'negatieve maat afgekeurd');
  bad = clone(); bad.families.push(clone().families[0]);
  assert.ok(validateParametricJson(bad, 't').length > 0, 'dubbele familie-id afgekeurd');
});

test('known AISC W12x26 dimensions', () => {
  const cat = loadJson(join(COLLECTIONS, 'aisc-steel-shapes', 'parametric.json'));
  const [, h, b, tw, tf] = findSize(cat, 'w-shapes', 'W12x26');
  assert.equal(h, 309.9);
  assert.equal(b, 164.8);
  assert.equal(tw, 5.8);
  assert.equal(tf, 9.7);
});

test('known UK UB 305x165x40 dimensions', () => {
  const cat = loadJson(join(COLLECTIONS, 'uk-steel-sections', 'parametric.json'));
  const [, h, b, tw, tf] = findSize(cat, 'ub', 'UB 305x165x40');
  assert.equal(h, 303.4);
  assert.equal(b, 165);
  assert.equal(tw, 6);
  assert.equal(tf, 10.2);
});

test('known JIS H 300x300 dimensions', () => {
  const cat = loadJson(join(COLLECTIONS, 'jis-steel-shapes', 'parametric.json'));
  const [, h, b, tw, tf] = findSize(cat, 'h-wide', 'H 300x300x10x15');
  assert.equal(h, 300);
  assert.equal(b, 300);
  assert.equal(tw, 10);
  assert.equal(tf, 15);
});

test('known ISMB 300 dimensions', () => {
  const cat = loadJson(join(COLLECTIONS, 'is-steel-shapes', 'parametric.json'));
  const [, h, b, tw, tf] = findSize(cat, 'ismb', 'ISMB 300');
  assert.equal(h, 300);
  assert.equal(b, 140);
  assert.equal(tw, 7.7);
  assert.equal(tf, 13.1);
});

test('EN catalog matches the built-in NL app tables for HEA 200 and IPE 300', () => {
  const cat = loadJson(join(COLLECTIONS, 'en-steel-profiles', 'parametric.json'));
  assert.deepEqual(findSize(cat, 'hea', 'HEA 200'), ['HEA 200', 190, 200, 6.5, 10, 18]);
  assert.deepEqual(findSize(cat, 'ipe', 'IPE 300'), ['IPE 300', 300, 150, 7.1, 10.7, 15]);
});

test('required national catalogs carry their main families', () => {
  const expect = {
    'aisc-steel-shapes': ['w-shapes', 's-shapes', 'hp-shapes', 'c-channels', 'mc-channels', 'wt-tees', 'l-angles', 'hss', 'hss-round', 'pipe'],
    'uk-steel-sections': ['ub', 'uc', 'pfc', 'uka'],
    'jis-steel-shapes': ['h-wide', 'h-middle', 'h-narrow', 'channels'],
    'gb-steel-shapes': ['hw', 'hm', 'hn', 'ht', 'i-beams', 'channels', 'equal-angles', 'unequal-angles', 'shs', 'rhs', 'round-tubes'],
    'is-steel-shapes': ['ismb', 'ishb', 'islb', 'iswb', 'npb', 'wpb', 'ismc', 'isa', 'shs', 'rhs', 'chs'],
    'au-steel-sections': ['ub', 'uc', 'pfc', 'ea', 'ua', 'shs', 'rhs', 'chs'],
    'za-steel-sections': ['ipe', 'ub', 'uc', 'pfc', 'tfc', 'angle-equal', 'angle-unequal', 'shs', 'rhs', 'chs'],
    'gost-steel-shapes': ['b-beams', 'sh-beams', 'k-columns', 'i-beams', 'channels', 'channels-p', 'equal-angles', 'unequal-angles', 'shs', 'rhs', 'round-tubes'],
    'en-steel-profiles': ['hea', 'heb', 'hem', 'ipe', 'upn', 'angle', 'tee', 'hollow', 'chs'],
    'ks-steel-shapes': ['h-wide', 'h-narrow'],
    'br-steel-shapes': ['w-beams', 'w-columns']
  };
  for (const [cid, fams] of Object.entries(expect)) {
    const cat = loadJson(join(COLLECTIONS, cid, 'parametric.json'));
    const have = cat.families.map(f => f.id);
    assert.deepEqual(fams.filter(f => !have.includes(f)), [], `${cid}: missing families`);
  }
});

// Placed drawings store the family id and the designation; losing one makes the
// app fall back to the default size.
test('sizes published before the worldwide extension are still there', () => {
  const kept = {
    'aisc-steel-shapes': { 'w-shapes': ['W8x31', 'W12x26'], 'c-channels': ['C6x10.5'], hss: ['HSS4x4x1/4'] },
    'is-steel-shapes': { ismb: ['ISMB 100', 'ISMB 600'], ishb: ['ISHB 450'], isa: ['ISA 150x90x12'] },
    'au-steel-sections': { ub: ['150UB18.0', '610UB113'], uc: ['310UC158'], pfc: ['380PFC'] },
    'gb-steel-shapes': { hw: ['HW 400x400'], hm: ['HM 588x300'], hn: ['HN 600x200'], 'i-beams': ['I45a'] },
    'gost-steel-shapes': { 'i-beams': ['I 10', 'I 60'], channels: ['U 5', 'U 30'] }
  };
  for (const [cid, families] of Object.entries(kept)) {
    const cat = loadJson(join(COLLECTIONS, cid, 'parametric.json'));
    for (const [family, names] of Object.entries(families)) {
      for (const name of names) assert.ok(findSize(cat, family, name), `${cid} ${name}`);
    }
  }
});

test('corrected Indian and Australian dimensions', () => {
  const is = loadJson(join(COLLECTIONS, 'is-steel-shapes', 'parametric.json'));
  assert.deepEqual(findSize(is, 'ismb', 'ISMB 100').slice(1, 5), [100, 50, 4.7, 7]);
  assert.deepEqual(findSize(is, 'ismb', 'ISMB 600').slice(1, 5), [600, 210, 12, 20.3]);
  const au = loadJson(join(COLLECTIONS, 'au-steel-sections', 'parametric.json'));
  assert.deepEqual(findSize(au, 'pfc', '180PFC').slice(1, 5), [180, 75, 6, 11]);
});
