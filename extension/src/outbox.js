/**
 * What's been saved but hasn't reached the library yet, kept in IndexedDB so nothing is
 * lost when you're signed out or offline.
 */
const open = () =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open('library', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('outbox', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('outbox', mode);
      const req = fn(tx.objectStore('outbox'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const keep = (item) => run('readwrite', (s) => s.put(item));
export const drop = (id) => run('readwrite', (s) => s.delete(id));
/** Oldest first, so they arrive in the order they were saved. */
export const waiting = async () => (await run('readonly', (s) => s.getAll())).sort((a, b) => a.at - b.at);
