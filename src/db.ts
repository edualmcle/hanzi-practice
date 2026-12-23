// A very small IndexedDB wrapper.
type StoreName = 'kv' | 'cards' | 'chars';
const KEYS: Record<StoreName, string> = { kv: 'k', cards: 'id', chars: 'c' };
let open: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  return (open ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('hanzi-practice', 1);
    req.onupgradeneeded = () => {
      for (const s of Object.keys(KEYS) as StoreName[]) req.result.createObjectStore(s, { keyPath: KEYS[s] });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const d = await database();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = f(tx.objectStore(store));
    tx.oncomplete = () => resolve((req ? req.result : undefined) as T);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const db = {
  all: <T>(s: StoreName) => run<T[]>(s, 'readonly', (o) => o.getAll()),
  put: (s: StoreName, v: unknown) => run<void>(s, 'readwrite', (o) => void o.put(v)),
  replace: (s: StoreName, rows: unknown[]) => run<void>(s, 'readwrite', (o) => { o.clear(); rows.forEach((r) => o.put(r)); }),
};
