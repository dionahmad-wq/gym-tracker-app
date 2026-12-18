import { createStore, del, get, set } from 'idb-keyval';

/** Minimales Key-Value-Interface – austauschbar (IndexedDB, LocalStorage, Memory, später Cloud). */
export interface StorageAdapter {
  readonly name: string;
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
}

export class IndexedDBAdapter implements StorageAdapter {
  readonly name = 'IndexedDB';
  private store = createStore('gym-tracker', 'kv');
  get<T>(key: string) {
    return get<T>(key, this.store);
  }
  set<T>(key: string, value: T) {
    return set(key, value, this.store);
  }
  remove(key: string) {
    return del(key, this.store);
  }
}

export class LocalStorageAdapter implements StorageAdapter {
  readonly name = 'LocalStorage';
  async get<T>(key: string) {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : (JSON.parse(raw) as T);
  }
  async set<T>(key: string, value: T) {
    localStorage.setItem(key, JSON.stringify(value));
  }
  async remove(key: string) {
    localStorage.removeItem(key);
  }
}

export class MemoryAdapter implements StorageAdapter {
  readonly name = 'Arbeitsspeicher';
  private map = new Map<string, unknown>();
  async get<T>(key: string) {
    return this.map.get(key) as T | undefined;
  }
  async set<T>(key: string, value: T) {
    this.map.set(key, structuredClone(value));
  }
  async remove(key: string) {
    this.map.delete(key);
  }
}

/** Wählt den besten verfügbaren Adapter. */
export async function detectAdapter(): Promise<StorageAdapter> {
  try {
    if (typeof indexedDB !== 'undefined') {
      const a = new IndexedDBAdapter();
      await a.set('__probe', 1);
      await a.remove('__probe');
      return a;
    }
  } catch {
    /* z. B. privater Modus */
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('__probe', '1');
      localStorage.removeItem('__probe');
      return new LocalStorageAdapter();
    }
  } catch {
    /* ignore */
  }
  return new MemoryAdapter();
}
