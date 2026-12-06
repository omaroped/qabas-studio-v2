// A tiny key-value store on IndexedDB (no library). One database, a few named stores.
// IndexedDB keeps far more than localStorage (hundreds of MB) and survives reloads; the browser
// is asked to keep it (navigator.storage.persist) so it is not cleared when the disk is low.
const DB = 'qabas-studio';
const STORES = ['posts', 'tombstones', 'trash', 'kv'] as const;
type StoreName = (typeof STORES)[number];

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

export interface PostWrites {
  put: (store: 'posts' | 'tombstones' | 'trash', key: string, value: unknown) => void;
  del: (store: 'posts' | 'tombstones' | 'trash', key: string) => void;
}

/**
 * Read a post and its tombstone, then write, all in ONE readwrite transaction over posts, tombstones and trash.
 * IndexedDB runs overlapping readwrite transactions one after the other, also across tabs, so two saves that
 * carry the same revision can never both pass the check. If `decide` throws, the transaction is aborted and
 * nothing is written; the error is passed on unchanged (an ApiError keeps its status).
 */
export async function postTransaction<P, T>(id: string, decide: (current: P | undefined, tombstone: unknown, w: PostWrites) => T): Promise<T> {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const tx = d.transaction(['posts', 'tombstones', 'trash'], 'readwrite');
    const w: PostWrites = { put: (s, k, v) => { tx.objectStore(s).put(v, k); }, del: (s, k) => { tx.objectStore(s).delete(k); } };
    const postReq = tx.objectStore('posts').get(id);
    const tombReq = tx.objectStore('tombstones').get(id);
    let result: T;
    let failed = false;
    tombReq.onsuccess = () => {   // requests in one transaction finish in order: the post was read first
      try {
        result = decide(postReq.result as P | undefined, tombReq.result, w);
      } catch (error) {
        failed = true;
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = tx.onabort = () => { if (!failed) reject(tx.error ?? new Error('Browser storage write failed (is the disk full?).')); };
  });
}

/** One read/modify/write transaction, including any archived entries, across browser tabs. */
export async function updateKey<T>(key: string, initial: T, edit: (current: T, archive: (item: unknown) => void) => T): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(['kv', 'trash'], 'readwrite');
    const kv = tx.objectStore('kv');
    const read = kv.get(key);
    let next: T;
    read.onsuccess = () => {
      try {
        next = edit(read.result ?? initial, (item) => tx.objectStore('trash').put(item, key + '/' + crypto.randomUUID()));
        kv.put(next, key);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(next);
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Browser storage write failed.'));
  });
}
