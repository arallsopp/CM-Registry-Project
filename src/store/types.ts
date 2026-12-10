export type ClaimStatus = 'pending' | 'confirmed';
export interface Claim { name: string; memberNo: string; contact: string; status: ClaimStatus; at: string }

export interface Car {
  id: string;
  /** Commission number or VIN, in its corrected form. */
  commission: string;
  /** Exactly what was typed, kept so a registrar can audit a correction. */
  commissionTyped: string;
  registration: string;
  engine: string;
  chassis: string;
  paintCode: string;
  trimCode: string;
  colour: string;
  notes: string;
  claim: Claim | null;
  createdAt: string;
  updatedAt: string;
}
export interface Photo { id: string; carId: string; blob: Blob; addedAt: string }

export type CarDetails = Omit<Car, 'id' | 'claim' | 'createdAt' | 'updatedAt'>;

/**
 * Everything the app needs from storage. The app only talks to this interface,
 * so a shared online database can replace IndexedDB without touching the screens.
 */
export interface RegisterStore {
  cars(): Promise<Car[]>;
  car(id: string): Promise<Car | null>;
  saveCar(car: Car): Promise<void>;
  deleteCar(id: string): Promise<void>;
  photos(carId?: string): Promise<Photo[]>;
  savePhoto(photo: Photo): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  /** Write everything, or nothing if any part fails. */
  saveAll(cars: Car[], photos: Photo[]): Promise<void>;
}
