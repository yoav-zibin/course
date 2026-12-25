// The opt-in reviewer may press one physical letter in a live native game field.
export const TEXT_KEY_PROFILE = 'game-text-keys-v1';
export const gameTextKey = key => typeof key === 'string' && ((key.length === 1 && /^[A-Z]$/.test(key)) || key === 'Backspace');

// Playwright installs this before app scripts in every document, including
// frames. A navigation or focus change cannot carry a one-use grant across.
export function installGameTextKeys(binding) {
  let grant;
  const isTextKey = key => key === 'Backspace' || /^[a-zA-Z]$/.test(key);
  const suppress = event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  function permitted(field, identity) {
    if (window !== window.top || location.href !== identity.url || performance.timeOrigin !== identity.documentEpoch ||
        !(field instanceof HTMLInputElement) || field.getRootNode() !== document ||
        document.activeElement !== field || !field.isConnected || field.type !== 'text' ||
        field.matches(':disabled') || field.readOnly || field.closest('form,[inert],[aria-hidden="true"],[aria-disabled="true"]') ||
        !['', 'on', 'off'].includes(field.autocomplete) ||
        (field.inputMode && field.inputMode !== 'text')) return false;
    const match = history.state?.buildPlayMatchId ?? new URLSearchParams(location.hash.slice(1)).get('match');
    const stage = field.closest('[data-testid="game-stage"]');
    if (match !== identity.match || !stage || stage.closest('[data-testid="finished-match"]') ||
        document.querySelector('[data-testid="sending-move"]')) return false;
    const rect = field.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return rect.width > 0 && rect.height > 0 && document.elementFromPoint(x, y) === field &&
      field.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
  }

  function currentEvent(event) {
    return grant && event.isTrusted && event.target === grant.field && permitted(grant.field, grant.identity);
  }

  window.addEventListener('keydown', event => {
    if (!isTextKey(event.key)) return;
    if (!currentEvent(event) || grant.down || (grant.key !== 'Backspace' && event.key.toUpperCase() !== grant.key) ||
        (grant.key === 'Backspace' && (event.key !== grant.key || event.shiftKey)) ||
        event.ctrlKey || event.altKey || event.metaKey || event.repeat) {
      suppress(event);
      return;
    }
    grant.down = true;
  }, true);
  window.addEventListener('keypress', event => {
    if (isTextKey(event.key) && (!currentEvent(event) || !grant.down)) suppress(event);
  }, true);
  window.addEventListener('beforeinput', event => {
    const letter = event.inputType === 'insertText' && /^[a-zA-Z]$/.test(event.data ?? '');
    const erase = event.inputType === 'deleteContentBackward';
    if (!letter && !erase) return;
    if (!currentEvent(event) || !grant.down || grant.edited ||
        (erase ? grant.key !== 'Backspace' : event.data.toUpperCase() !== grant.key)) {
      suppress(event);
      return;
    }
    grant.edited = true;
  }, true);
  window.addEventListener('keyup', event => {
    if (isTextKey(event.key) && (!currentEvent(event) || !grant.down)) suppress(event);
  }, true);

  Object.defineProperty(window, binding, {value: Object.freeze({
    arm(key, identity) {
      const field = document.activeElement;
      if (grant || !permitted(field, identity)) return false;
      grant = {key, identity, field, down: false, edited: false};
      return true;
    },
    finish() {
      const delivered = grant?.down && permitted(grant.field, grant.identity) &&
        (grant.edited || grant.key === 'Backspace');
      grant = undefined;
      return delivered === true;
    },
  })});
}

export async function pressGameTextKey(page, binding, key, identity) {
  if (!gameTextKey(key) || !identity || page.mainFrame() !== identity.frame || page.url() !== identity.url) return false;
  const {url, documentEpoch, match} = identity;
  if (!await page.evaluate(({binding, key, identity}) => window[binding]?.arm(key, identity) === true,
    {binding, key, identity: {url, documentEpoch, match}})) return false;
  let delivered = false;
  try {
    await page.keyboard.press(key);
  } finally {
    delivered = await page.evaluate(binding => window[binding]?.finish() === true, binding).catch(() => false);
  }
  return delivered;
}
