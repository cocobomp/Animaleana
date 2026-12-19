// Les photos du mode photo, gardées sur cet appareil seulement (IndexedDB) : pas dans la partie, donc jamais dans une
// sauvegarde exportée ni dans la synchronisation d'un compte. Les MAX_PHOTOS dernières ; les plus vieilles s'effacent.

const DB = 'animaleana.photos';
const STORE = 'photos';
export const MAX_PHOTOS = 40;

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(new Error('Photos : lecture ou écriture impossible sur cet appareil', { cause: request.error }));
});

async function withStore(mode, work) {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
  const db = await done(open);
  try {
    return await work(db.transaction(STORE, mode).objectStore(STORE));
  } finally {
    db.close();
  }
}

/** Garde une photo { blob, name, at } ; la renvoie avec son id. */
export const savePhoto = (photo) => withStore('readwrite', async (store) => {
  const id = await done(store.add(photo));
  const keys = await done(store.getAllKeys());
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS))) await done(store.delete(key));
  return { ...photo, id };
});

/** Toutes les photos, la plus récente d'abord. */
export const listPhotos = () => withStore('readonly', async (store) => (await done(store.getAll())).reverse());

export const deletePhoto = (id) => withStore('readwrite', (store) => done(store.delete(id)));
