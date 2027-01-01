// A small store on the device (IndexedDB) that survives closing the app or a
// restart. If the browser refuses it (some private windows), everything still
// works from memory until the page closes.
"use client";

type Table = "kv" | "queue";
const NAME = "bookmydoc";
const memory: Record<Table, Map<string, unknown>> = { kv: new Map(), queue: new Map() };
let opening: Promise<IDBDatabase | null> | null = null;

function open() {
  opening ??= new Promise((done) => {
    try {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("kv"); r.result.createObjectStore("queue"); };
      r.onsuccess = () => {
        r.result.onversionchange = () => { r.result.close(); opening = null; };
        r.result.onclose = () => { opening = null; };
        done(r.result);
      };
      r.onerror = () => done(null);
      r.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
  return opening;
}

async function run<T>(table: Table, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  if (!db) throw new Error("no-store");
  return new Promise((done, fail) => {
    const tx = db.transaction(table, mode, { durability: "strict" });
    const r = work(tx.objectStore(table));
    tx.oncomplete = () => done(r ? r.result : undefined);
    tx.onerror = tx.onabort = () => fail(tx.error ?? new Error("no-store"));
  });
}

export async function put(table: Table, key: string, value: unknown): Promise<boolean> {
  memory[table].set(key, value);
  try { await run(table, "readwrite", (s) => { s.put(value, key); }); return true; } catch { return false; }
}
export async function get<T>(table: Table, key: string): Promise<T | undefined> {
  try { return (await run<T>(table, "readonly", (s) => s.get(key) as IDBRequest<T>)) ?? undefined; } catch { return memory[table].get(key) as T | undefined; }
}
export async function all<T>(table: Table): Promise<T[]> {
  try { return (await run<T[]>(table, "readonly", (s) => s.getAll() as IDBRequest<T[]>)) ?? []; } catch { return [...memory[table].values()] as T[]; }
}
export async function keys(table: Table): Promise<string[]> {
  try { return ((await run(table, "readonly", (s) => s.getAllKeys())) ?? []).map(String); } catch { return [...memory[table].keys()]; }
}
export async function drop(table: Table, key: string) {
  memory[table].delete(key);
  try { await run(table, "readwrite", (s) => { s.delete(key); }); } catch { /* memory only */ }
}
export async function clear(table: Table) {
  memory[table].clear();
  try { await run(table, "readwrite", (s) => { s.clear(); }); } catch { /* memory only */ }
}
