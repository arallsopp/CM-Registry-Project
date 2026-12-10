import type { Car, Photo, RegisterStore } from './types';

const NAME = 'tr-car-register';

function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('cars', { keyPath: 'id' });
      req.result.createObjectStore('photos', { keyPath: 'id' }).createIndex('carId', 'carId');
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}

export function idbStore(): RegisterStore {
  let db: Promise<IDBDatabase> | null = null;
  const get = () => (db ??= open().catch((e) => { db = null; throw e; }));

  const read = async <T>(name: string, query: (s: IDBObjectStore) => IDBRequest): Promise<T> => {
    const d = await get();
    return new Promise((ok, fail) => {
      const req = query(d.transaction(name).objectStore(name));
      req.onsuccess = () => ok(req.result as T);
      req.onerror = () => fail(req.error);
    });
  };
  const write = async (work: (cars: IDBObjectStore, photos: IDBObjectStore) => void): Promise<void> => {
    const d = await get();
    return new Promise((ok, fail) => {
      const tx = d.transaction(['cars', 'photos'], 'readwrite');
      tx.oncomplete = () => ok();
      tx.onerror = tx.onabort = () => fail(tx.error);
      work(tx.objectStore('cars'), tx.objectStore('photos'));
    });
  };

  return {
    cars: () => read<Car[]>('cars', (s) => s.getAll()),
    car: async (id) => (await read<Car | undefined>('cars', (s) => s.get(id))) ?? null,
    saveCar: (car) => write((cars) => cars.put(car)),
    deleteCar: (id) => write((cars, photos) => {
      cars.delete(id);
      photos.index('carId').openKeyCursor(IDBKeyRange.only(id)).onsuccess = (e) => {
        const cur = (e.target as IDBRequest<IDBCursor | null>).result;
        if (cur) { photos.delete(cur.primaryKey); cur.continue(); }
      };
    }),
    photos: (carId) => read<Photo[]>('photos', (s) => (carId ? s.index('carId').getAll(carId) : s.getAll()))
      .then((p) => p.sort((a, b) => a.addedAt.localeCompare(b.addedAt))),
    savePhoto: (photo) => write((_, photos) => photos.put(photo)),
    deletePhoto: (id) => write((_, photos) => photos.delete(id)),
    saveAll: (c, p) => write((cars, photos) => { c.forEach((x) => cars.put(x)); p.forEach((x) => photos.put(x)); }),
  };
}
