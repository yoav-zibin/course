import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {sceneFontFamily} from '../src/game/fonts';
import {validateSpec} from '../src/game/validation';

const repo = resolve(import.meta.dirname, '../../..');
const spec = (extra: Record<string, unknown> = {}) => ({format: 'buildplay-ui', version: 1,
  viewport: {width: 300, height: 300},
  boards: [{id: 'board', kind: 'grid', x: 0, y: 0, width: 300, height: 300, rows: 3, columns: 3}],
  piece_types: {token: {shape: 'circle', width: 60, height: 60}},
  ui_code: 'const gameUI={reduce(){return {scene:{}}}}', ...extra});

test('the font opt-in validates like the server, case for case', () => {
  const cases = JSON.parse(readFileSync(
    join(repo, 'tests/fixtures/declarative/font-cases.json'), 'utf8')) as
    {name: string; valid: boolean; font?: unknown}[];
  assert.equal(cases.length, 10);
  for (const item of cases) {
    const candidate = spec('font' in item ? {font: item.font} : {});
    if (item.valid) assert.deepEqual(validateSpec(candidate), candidate, item.name);
    else assert.throws(() => validateSpec(candidate), Error, item.name);
  }
});

test('a game that does not opt in gets no fontFamily at all, anywhere', () => {
  for (const platform of ['web', 'ios', 'android', 'windows'])
    assert.equal(sceneFontFamily(undefined, platform), undefined, platform);
});

test('rounded and sans map to faces each platform already ships', () => {
  // Web keeps a whole stack, rounded first and a sans last, so a machine
  // without any rounded face still never falls back to a serif.
  const web = sceneFontFamily({family: 'rounded'}, 'web')!;
  assert.match(web, /^ui-rounded,/);
  assert.match(web, /Arial Rounded MT Bold/);
  assert.match(web, /sans-serif$/);
  assert.match(sceneFontFamily({family: 'sans'}, 'web')!, /^system-ui,.*sans-serif$/);
  // Native fontFamily is one name. iOS SVG text resolves real families
  // through the legacy RCTFont, not the ui-rounded design keyword; Android
  // ships no rounded face, so rounded is honestly its sans there.
  assert.equal(sceneFontFamily({family: 'rounded'}, 'ios'), 'Arial Rounded MT Bold');
  assert.equal(sceneFontFamily({family: 'sans'}, 'ios'), 'System');
  assert.equal(sceneFontFamily({family: 'rounded'}, 'android'), 'sans-serif');
  assert.equal(sceneFontFamily({family: 'sans'}, 'android'), 'sans-serif');
  for (const platform of ['ios', 'android'])
    for (const family of ['rounded', 'sans'] as const)
      assert.doesNotMatch(sceneFontFamily({family}, platform)!, /,/, `${platform} ${family}`);
});
