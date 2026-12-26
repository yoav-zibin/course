const assert = require('node:assert/strict');
const {test} = require('node:test');
const {runInNewContext} = require('node:vm');

async function turnProbe(ariaLabel) {
  const {visibleTurnReady} = await import('../../audit/blind-play-observation.mjs');
  const box = {left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20};
  const visible = {checkVisibility: () => true, getBoundingClientRect: () => box};
  const children = {};
  const nodes = {
    '[data-testid="game-stage"]': {...visible, querySelector: selector => children[selector] ?? null},
    '[data-testid="history-status"]': {...visible, getAttribute: () => ariaLabel, textContent: 'Player 2'},
  };
  const check = runInNewContext(`(${visibleTurnReady})`, {
    document: {querySelector: selector => nodes[selector] ?? null},
    innerWidth: 390, innerHeight: 844,
  });
  return {
    check,
    setSending(active) {
      children['[data-testid="sending-move"]'] = active ? visible : null;
    },
  };
}

test('the readiness probe recognizes each simultaneous turn by full player name', async () => {
  const {check} = await turnProbe('Current turn · Player 2, Player 10');
  assert.equal(check('Player 2'), true);
  assert.equal(check('Player 10'), true);
  assert.equal(check('Player 1'), false);
});

test('an online board remains unavailable until its move submission clears', async () => {
  const {check, setSending} = await turnProbe('Current turn · Player 2');
  setSending(true);
  assert.equal(check('Player 2'), false);
  setSending(false);
  assert.equal(check('Player 2'), true);
});
