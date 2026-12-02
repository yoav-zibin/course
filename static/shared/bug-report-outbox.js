/* Durable player reports shared by the Portal and standalone pages. Storage
 * contains the submitted evidence and its scope, never authentication headers. */
(function (root) {
  "use strict";
  const prefix = "buildplay.bug-report.v1.";
  function storageIsFull(error) {
    return error?.name === "QuotaExceededError" || error?.name === "NS_ERROR_DOM_QUOTA_REACHED";
  }

  function createOutbox(storage, exclusive, makeId, isOnline) {
    const inFlight = new Map();

    async function read(key) {
      const raw = await storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    }

    function deliver(key, senderFor, immediate = false, isCurrent = () => true) {
      if (inFlight.has(key)) return inFlight.get(key);
      const pending = (async () => {
        const entry = await read(key);
        if (!entry || !isCurrent() || !isOnline()) return null;
        const send = senderFor(entry.scope);
        if (!send) return null;
        if (entry.retryAt > Date.now() && !(immediate && entry.networkFailure)) return null;
        let receipt;
        try {
          receipt = await send(entry.body, entry.id);
        } catch (error) {
          const status = error?.status;
          // Retry authentication, timeouts, transaction conflicts and rate
          // limits. Invalid evidence needs correction by the sender.
          if (status >= 400 && status < 500 && ![401, 403, 408, 409, 429].includes(status)) {
            await exclusive(() => storage.removeItem(key));
            throw error;
          }
          const attempts = (entry.attempts || 0) + 1;
          const delay = status === 429 ? 60 * 60_000 : Math.min(5 * 60_000, 15_000 * 2 ** Math.min(attempts - 1, 5));
          await exclusive(async () => {
            // A different tab may have acknowledged the same delivery.
            if (await storage.getItem(key)) {
              await storage.setItem(key, JSON.stringify({...entry, attempts, retryAt: Date.now() + delay, networkFailure: !status}));
            }
          }).catch(() => {}); // The original report is already durable.
          return null;
        }
        // A failed cleanup can safely be retried with the same server key.
        await exclusive(() => storage.removeItem(key)).catch(() => {});
        return receipt;
      })().finally(() => inFlight.delete(key));
      inFlight.set(key, pending);
      return pending;
    }

    async function submit(scope, body, send) {
      const id = makeId();
      const key = prefix + (body.automatic ? "auto." : "manual.") + id;
      const saved = await exclusive(async () => {
        const keys = (await storage.keys()).filter(item => item.startsWith(prefix));
        if (keys.length >= 5) return "queue";
        try {
          await storage.setItem(key, JSON.stringify({id, scope, body}));
          return "saved";
        } catch (error) {
          if (!storageIsFull(error)) throw error;
          return "storage";
        }
      });
      if (saved !== "saved") {
        // The caller retains the draft on error. A queued result would clear it
        // and claim that an entry which could not be written will send later.
        if (!isOnline()) throw new Error(saved === "queue"
          ? "The saved bug report queue is full. Reconnect and try sending the report again."
          : "Device storage is full. Reconnect and try sending the report again.");
        return send(body, id);
      }
      return deliver(key, entryScope => entryScope === scope ? send : undefined);
    }

    async function flush(senderFor, immediate = false, isCurrent = () => true) {
      if (!isOnline() || !isCurrent()) return;
      for (const key of await storage.keys()) {
        if (!isCurrent() || !isOnline()) return;
        if (key.startsWith(prefix)) await deliver(key, senderFor, immediate, isCurrent).catch(() => {});
      }
    }

    return {submit, flush};
  }
  if (typeof module !== "undefined" && module.exports) module.exports = {createOutbox};
  else root.BuildPlayBugReportOutbox = {createOutbox};
})(globalThis);
