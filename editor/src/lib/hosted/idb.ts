// A tiny key-value store on IndexedDB (no library). One database, a few named stores.
// IndexedDB keeps far more than localStorage (hundreds of MB) and survives reloads; the browser
// is asked to keep it (navigator.storage.persist) so it is not cleared when the disk is low.
const DB = 'qabas-studio';
export const STORES = ['posts', 'tombstones', 'trash', 'kv'] as const;
export type StoreName = (typeof STORES)[number];

let opening: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = null; reject(req.error ?? new Error('Could not open browser storage.')); };
    req.onblocked = () => console.warn('Qabas storage upgrade is waiting for another open tab to close.');
  });
  return opening;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, body: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then((d) => new Promise<T>((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = body(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error ?? new Error('Browser storage write failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('Browser storage write was cancelled (is the disk full?).'));
  }));
}

export const idbGet = <T>(store: StoreName, key: string) => run<T | undefined>(store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
export const idbPut = (store: StoreName, key: string, value: unknown) => run(store, 'readwrite', (s) => s.put(value, key));
export const idbDel = (store: StoreName, key: string) => run(store, 'readwrite', (s) => s.delete(key));
export const idbAll = <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);

/** Ask the browser not to evict our data under storage pressure. Returns whether it agreed. */
export async function askPersistent(): Promise<boolean> {
  try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; }
  catch (e) { console.warn('Persistent storage request failed:', e); return false; }
}
