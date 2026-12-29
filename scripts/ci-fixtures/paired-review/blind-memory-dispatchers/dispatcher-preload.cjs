'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {appendFileSync, openSync, readFileSync} = require('node:fs');
const {createRequire} = require('node:module');
const path = require('node:path');

const arm = process.env.BLIND_MEMORY_DISPATCHER_ARM;
const output = process.env.BLIND_MEMORY_NODE_SAMPLE;
const scratch = process.env.RUNNER_TEMP;
assert.equal(process.env.GITHUB_ACTIONS, 'true');
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.equal(process.version, 'v22.23.5');
assert(['stock', 'bounded'].includes(arm));
assert(path.isAbsolute(scratch) && path.isAbsolute(output));
assert.equal(output, path.join(scratch, 'blind-memory-progression', 'node-memory.jsonl'));

const playwright = createRequire(require.resolve('playwright/package.json', {paths: [process.cwd()]}));
assert.equal(playwright('playwright-core/package.json').version, '1.64.1');
const bundle = playwright.resolve('playwright-core/lib/coreBundle');
const bundleHash = createHash('sha256').update(readFileSync(bundle)).digest('hex');
assert.equal(bundleHash, '829521b67ed7be90c7d6d6098ff39f2241562d47e4ad7ccab13710924a56001d');

const limit = arm === 'bounded' ? 256 : null;
const {setMaxDispatchersForTest} = playwright(bundle).server;
assert.equal(typeof setMaxDispatchersForTest, 'function');
if (limit !== null) setMaxDispatchersForTest(limit);

const fd = openSync(output, 'wx', 0o600);
const birth = readFileSync('/proc/self/stat', 'utf8').split(') ').at(-1).split(' ')[19];
assert(/^\d+$/.test(birth));

function sample(phase) {
  const {rss, heapUsed, heapTotal, external, arrayBuffers} = process.memoryUsage();
  appendFileSync(fd, `${JSON.stringify({
    phase, arm, limit, pid: process.pid, birth, bundleHash,
    monotonic_seconds: Number(process.hrtime.bigint()) / 1e9,
    rss, heapUsed, heapTotal, external, arrayBuffers,
  })}\n`);
}

sample('start');
setInterval(() => sample('periodic'), 5000).unref();
process.once('exit', () => sample('exit'));
