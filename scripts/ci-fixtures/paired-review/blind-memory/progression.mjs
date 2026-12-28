import assert from 'node:assert/strict';
import {access, open, rename, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const DRAW = [1, 2, 3, 5, 4, 6, 8, 7, 9];
const TOTAL = 80 * DRAW.length;
const DOSE = 2342;
const isCell = control => /^Cell [1-9]$/.test(control.label);
const enabled = control => !control.disabled;
const ready = control => /^I.m ready$/.test(control.label) && enabled(control);
const pass = control => control.label === 'Pass the device' && enabled(control);

class ReceiptTail {
  constructor(file) {
    this.file = file;
    this.position = 0;
    this.fragment = '';
    this.cursor = [];
    this.terminal = null;
  }

  async read() {
    const file = await open(this.file);
    try {
      const bytes = Buffer.alloc(32 * 1024);
      for (;;) {
        const {bytesRead} = await file.read(bytes, 0, bytes.length, this.position);
        if (!bytesRead) return;
        this.position += bytesRead;
        // Journals are UTF-8. Decode only complete LF-terminated byte lines.
        const chunk = this.fragment + bytes.subarray(0, bytesRead).toString('latin1');
        const rows = chunk.split('\n');
        this.fragment = rows.pop();
        for (const row of rows) {
          const event = JSON.parse(Buffer.from(row, 'latin1').toString('utf8'));
          if (event.kind !== 'match_update' && event.kind !== 'match_finished') continue;
          assert.equal(event.mode, 'pass_and_play');
          assert.equal(event.seats, 2);
          if (this.cursor.length) assert.equal(event.match, this.cursor[0].match);
          const latest = this.cursor.at(-1);
          if (latest?.moves === event.moves) continue;
          assert.equal(event.moves, this.cursor.length, 'Native cursor must be contiguous');
          assert.equal(this.terminal, null, 'Extra event after natural finish');
          if (event.kind === 'match_finished') this.terminal = event;
          this.cursor.push(event);
        }
      }
    } finally {
      await file.close();
    }
  }

  async confirm(expected) {
    for (let attempt = 0; attempt < 120; attempt++) {
      await this.read();
      const actual = this.cursor.at(-1)?.moves ?? -1;
      assert(actual <= expected, 'Unexpected extra native move');
      if (actual === expected) return;
      await delay(100);
    }
    assert.fail(`No native receipt for expected move ${expected}`);
  }
}

async function boundary(output, phase, data) {
  const file = path.join(output, `${phase}.json`);
  await writeFile(file + '.tmp', JSON.stringify(data), {flag: 'wx'});
  await rename(file + '.tmp', file);
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      await access(path.join(output, `${phase}.ack`));
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await delay(100);
    }
  }
  assert.fail(`Outside sampler did not acknowledge ${phase}`);
}

export async function playProgression({observe, tap, output, evidence}) {
  const arm = process.env.BLIND_MEMORY_ARM;
  assert(['stationary', 'progression'].includes(arm));
  const receipts = new ReceiptTail(path.join(evidence, 'events.jsonl'));
  const proofs = [];
  let latest;
  let observations = 0;
  let measured = false;
  let dose = 0;
  async function capture() {
    observations++;
    assert(observations <= 7200, 'Bounded diagnostic observation budget');
    const previous = latest?.ordinal;
    latest = await observe();
    if (measured) {
      assert.equal(latest.ordinal, previous + 1, 'An extra archive frame changed the measured capture dose');
      assert(++dose <= DOSE, 'Measured capture dose exhausted before phase boundary');
      await delay(325);
    }
    return latest;
  }
  function findCell(view, label) {
    return view.controls.find(control => control.label === label && enabled(control));
  }

  await receipts.confirm(0);
  let openingHandoff = null;
  for (let attempt = 0; attempt < 20; attempt++) {
    const view = await capture();
    if (findCell(view, 'Cell 1')) break;
    const approve = view.controls.find(ready);
    const passDevice = view.controls.find(pass);
    if (approve || passDevice) {
      assert(!view.controls.some(isCell), 'Board target visible in opening handoff');
      if (approve) openingHandoff = view.ordinal;
      await tap(approve ?? passDevice);
    }
    await delay(325);
  }
  assert(findCell(latest, 'Cell 1'), 'No common open board after private startup');
  const match = receipts.cursor[0].match;
  await boundary(output, 'measure-start', {arm, match, moves: 0, ordinal: latest.ordinal});
  measured = true;

  async function stopMeasure(moves) {
    assert.equal(dose, DOSE);
    await receipts.confirm(moves);
    await boundary(output, 'measure-stop', {arm, match, moves, ordinal: latest.ordinal, dose});
    measured = false;
  }

  if (arm === 'stationary') {
    while (dose < DOSE) {
      const view = await capture();
      assert(findCell(view, 'Cell 1'), 'Stationary visible control changed unexpectedly');
    }
    await stopMeasure(0);
  }

  for (let move = 0; move < TOTAL; move++) {
    const label = `Cell ${DRAW[move % DRAW.length]}`;
    let handoff = move === 0 ? openingHandoff : null;
    let chosen;
    let actingFrame;
    for (let attempt = 0; attempt < 20; attempt++) {
      const view = await capture();
      const approve = view.controls.find(ready);
      const passDevice = view.controls.find(pass);
      if (approve || passDevice) {
        assert(!view.controls.some(isCell), 'Board target visible behind the handoff');
        if (approve) {
          assert.equal(handoff, null, 'Repeated Ready at the same cursor');
          handoff = view.ordinal;
        }
        await tap(approve ?? passDevice);
      } else {
        chosen = findCell(view, label);
        if (chosen && (move === 0 || handoff !== null)) {
          actingFrame = view.ordinal;
          break;
        }
      }
      if (!measured) await delay(325);
    }
    assert(chosen && actingFrame, `No visible input at move ${move + 1}`);
    if (move > 0) assert(handoff !== null, 'Required private Ready was not observed');

    if (measured) {
      const desired = Math.floor((move + 1) * DOSE / TOTAL);
      while (dose < desired) {
        const view = await capture();
        chosen = findCell(view, label);
        assert(chosen, 'Visible input changed during paced sample');
        actingFrame = view.ordinal;
      }
      if (move === TOTAL - 1) await stopMeasure(move);
    }
    await tap(chosen);
    await receipts.confirm(move + 1);
    if (move + 1 < TOTAL) assert.equal(receipts.terminal, null);
    proofs.push({move: move + 1, cell: label, handoff, actingFrame});
    await delay(325);
  }
  const final = receipts.terminal;
  assert(final?.moves === TOTAL && final.status === 'over' && final.outcome === 'draw');
  await writeFile(path.join(output, 'progression.json'),
                  JSON.stringify({arm, match, observations, proofs}), {flag: 'wx'});
}
