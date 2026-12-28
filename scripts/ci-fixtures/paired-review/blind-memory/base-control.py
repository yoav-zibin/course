"""Derive a synthetic capture-only comparison from the exact archived smoke."""
import hashlib
import sys
from pathlib import Path

SOURCE_PINS = {
    "blind-play-smoke.mjs": "234adc68a25ad6572a74f0892235572648a68d0ee5c62396380acb9cc9824523",
    "blind-play-host.mjs": "e03d9fef0d8b8e33612fd5f8e50bf810792efdbfafab984cf48e2a5408ff735c",
    "blind-play-observation.mjs": "dbcc1fe47779e3df3e69860e9ee2cf20b179c2f72f560cfa35b6f81139cb3ae2",
}


def replace_exact(source, old, new):
    if source.count(old) != 1:
        raise ValueError("Stock smoke anchor changed")
    return source.replace(old, new)


def main():
    audit = Path(sys.argv[1]).resolve(strict=True)
    for name, expected in SOURCE_PINS.items():
        if hashlib.sha256((audit / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f"Archive source mismatch: {name}")
    source = (audit / "blind-play-smoke.mjs").read_text()
    source = replace_exact(source, "import {readFile, writeFile} from 'node:fs/promises';",
                           "import {readFile, rename, writeFile} from 'node:fs/promises';")
    source = replace_exact(source, "import {spawn} from 'node:child_process';",
                           "import {once} from 'node:events';")
    source = replace_exact(source, """  const child = spawn(process.execPath, ['audit/blind-play-host.mjs', settings, evidence],
    {stdio: ['pipe', 'pipe', 'inherit']});
  const ended = new Promise(resolve => child.once('exit', resolve));
  const lines = createInterface({input: child.stdout})[Symbol.asyncIterator]();""", """  const scope = path.dirname(output);
  const cgroup = (await readFile('/proc/self/cgroup', 'utf8')).trim();
  assert(cgroup.startsWith('0::/') && !cgroup.includes('/blind-memory-'));
  await writeFile(path.join(scope, 'actor-settings-ready.tmp'), String(process.pid) + '\\n', {flag: 'wx'});
  await rename(path.join(scope, 'actor-settings-ready.tmp'), path.join(scope, 'actor-settings-ready'));
  const ended = (async () => {
    for (;;) {
      try { return Number(await readFile(path.join(scope, 'driver-exit'), 'utf8')); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        await delay(100);
      }
    }
  })();
  const lines = createInterface({input: process.stdin})[Symbol.asyncIterator]();""")
    source = replace_exact(source, """  function act(command) {
    // One operation at a time is part of the broker protocol.
    activeCommand = JSON.stringify(command);
    child.stdin.write(activeCommand + '\\n');
    return lines.next().then(({value, done}) => {
      assert(!done, `Host exited at ${stage}`);
      return JSON.parse(value);
    });
  }""", """  async function act(command) {
    activeCommand = JSON.stringify(command);
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), 145_000);
    try {
      if (!process.stdout.write(activeCommand + '\\n')) {
        await once(process.stdout, 'drain', {signal: deadline.signal});
      }
      const pending = lines.next();
      const timed = new Promise((resolve, reject) => {
        deadline.signal.addEventListener('abort', () => reject(new Error('Host response deadline')), {once:true});
      });
      const {value, done} = await Promise.race([pending, timed]);
      assert(!done, `Host exited at ${stage}`);
      return JSON.parse(value);
    } finally {
      clearTimeout(timer);
    }
  }""")
    if source.count("child.stdin.end();") != 3:
        raise ValueError("Stock close paths changed")
    source = source.replace("child.stdin.end();", "process.stdout.end();")
    source = replace_exact(source, "    child.kill('SIGTERM');",
                           "    process.stdout.end();\n    process.stdin.destroy();")
    old = "    stage = `play ${mode}`;"
    source = replace_exact(source, old, '''    stage = 'settled stationary capture control';
    let opened = false;
    for (let attempt = 0; attempt < 70 && !opened; attempt++) {
      const view = await observe();
      const ready = view.controls.find(control => !control.disabled && /^I.m ready$/.test(control.label));
      if (ready) await tap(ready);
      opened = view.controls.some(control => !control.disabled && /^Cell [1-9]$/.test(control.label));
      if (!opened) await delay(325);
    }
    assert(opened, 'The synthetic board never reached a visible legal turn');
    const before = (await eventsFrom()).filter(event => event.kind.startsWith('match_')).at(-1);
    assert(before?.mode === mode && before.moves === 0 && before.seats === 2);
    const captureCount = Number(process.env.BLIND_MEMORY_CAPTURE_COUNT);
    assert([30, 2342].includes(captureCount));
    const ordinals = [];
    const beforeOrdinal = observationOrdinal;
    for (let frame = 0; frame < captureCount; frame++) {
      const view = await observe();
      assert(view.controls.some(control => !control.disabled && /^Cell [1-9]$/.test(control.label)));
      ordinals.push(view.ordinal);
      await delay(325);
    }
    const after = (await eventsFrom()).filter(event => event.kind.startsWith('match_')).at(-1);
    assert.equal(after?.match, before.match);
    assert.equal(after?.moves, before.moves);
    await writeFile(path.join(output, 'stationary.json'), JSON.stringify({
      match: before.match, beforeMoves: before.moves, afterMoves: after.moves,
      beforeOrdinal, afterOrdinal: observationOrdinal, ordinals,
    }), {flag: 'wx'});
    stage = `play ${mode}`;''')
    source = replace_exact(source, """  await scenario('multiplayer', true, {rosterCatalog});
  await scenario('pass_and_play', true, {scrollOnly: true});
  await scenario('pass_and_play', true);
  await scenario('computer', false);
  await scenario('multiplayer', false, {waitForTurn:true});""",
                           "  await scenario('pass_and_play', true);")
    generated = audit / "blind-memory-control.mjs"
    if generated.exists():
        if generated.read_bytes() != source.encode():
            raise ValueError("Existing diagnostic driver mismatch")
    else:
        with generated.open("x") as output:
            output.write(source)


if __name__ == "__main__":
    main()
