const DB_NAME = 'rafiqa_avatar_db_v1';
const STORE_NAME = 'avatars';
const ACTIVE_KEY = 'active_custom_avatar';

export interface StoredCustomAvatar {
  fileName: string;
  data: ArrayBuffer;
  savedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open avatar database'));
  });
}

export async function saveCustomAvatar(fileName: string, data: ArrayBuffer): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredCustomAvatar = {
        fileName,
        data: data.slice(0),
        savedAt: new Date().toISOString(),
      };
      const req = store.put(record, ACTIVE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to store avatar'));
    });
  } finally {
    db.close();
  }
}

export async function loadCustomAvatar(): Promise<StoredCustomAvatar | null> {
  try {
    const db = await openDb();
    try {
      return await new Promise<StoredCustomAvatar | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(ACTIVE_KEY);
        req.onsuccess = () => {
          const val = req.result as StoredCustomAvatar | undefined;
          if (val && val.data instanceof ArrayBuffer && val.data.byteLength > 0) {
            resolve(val);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => reject(req.error || new Error('Failed to read avatar'));
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearCustomAvatar(): Promise<void> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.delete(ACTIVE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error || new Error('Failed to clear avatar'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore storage cleanup errors
  }
}
