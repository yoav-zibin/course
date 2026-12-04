const storeName = 'accounts';
// Older bundles reject this as an unreadable snapshot instead of creating an
// empty account and overwriting the promoted save.
export const accountOverflowMarker = '{"accountStorage":"indexeddb"}';

async function accountTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  if (!globalThis.indexedDB) throw new Error('IndexedDB is unavailable.');
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = globalThis.indexedDB.open('buildplay-account-overflow', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode, {durability: 'strict'});
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || request.error || new Error('Browser storage transaction aborted.'));
    });
  } finally {
    database.close();
  }
}

export const readOverflowAccount = (key: string): Promise<unknown> =>
  accountTransaction('readonly', store => store.get(key));
export const storeOverflowAccount = (key: string, value: string) =>
  accountTransaction('readwrite', store => store.put(value, key));
export const removeOverflowAccount = (key: string) =>
  accountTransaction('readwrite', store => store.delete(key));
