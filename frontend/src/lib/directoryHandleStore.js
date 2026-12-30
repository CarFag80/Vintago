// Persist the user-granted photo directory handle in IndexedDB so the
// DCIM/Camera folder only has to be chosen once. The handle itself is
// not photo data; Chrome still asks permission before each reuse when
// the previous grant has expired.

const DB_NAME = "vintago-handles";
const STORE = "handles";
const KEY = "photo-directory";

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function savePhotoDirectoryHandle(handle) {
  try {
    await withStore("readwrite", (store) => store.put(handle, KEY));
    return true;
  } catch {
    return false;
  }
}

export async function loadPhotoDirectoryHandle() {
  try {
    return (await withStore("readonly", (store) => store.get(KEY))) || null;
  } catch {
    return null;
  }
}
