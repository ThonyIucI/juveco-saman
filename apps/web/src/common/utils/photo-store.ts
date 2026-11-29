/**
 * Las fotos del formulario público guardadas en el celular (IndexedDB), para que no se pierdan si
 * se recarga la página o se va la señal, igual que el resto del borrador. `localStorage` no sirve:
 * solo guarda texto y se llena con una foto. Si IndexedDB no está (modo privado), se sigue sin guardar.
 */

const DB_NAME = "juveco-census";
const DB_VERSION = 1;
const STORE = "photos";

export interface IStoredPhoto {
  key: string;
  blob: Blob;
  createdAt: number;
}

const openDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/* Abre, corre una operación en una transacción y cierra. Cualquier falla se traga: guardar es un extra. */
const withStore = async <T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => {
  try {
    const db = await openDb();
    try {
      return await new Promise<T>((resolve, reject) => {
        const request = run(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
};

export const loadStoredPhotos = async (): Promise<IStoredPhoto[]> => {
  const photos = await withStore<IStoredPhoto[]>("readonly", (store) => store.getAll() as IDBRequest<IStoredPhoto[]>);
  return [...(photos ?? [])].sort((first, second) => first.createdAt - second.createdAt);
};

export const saveStoredPhoto = async (photo: IStoredPhoto): Promise<void> => {
  await withStore("readwrite", (store) => store.put(photo));
};

export const deleteStoredPhoto = async (key: string): Promise<void> => {
  await withStore("readwrite", (store) => store.delete(key));
};

export const clearStoredPhotos = async (): Promise<void> => {
  await withStore("readwrite", (store) => store.clear());
};
