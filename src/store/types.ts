export type ClaimStatus = 'pending' | 'confirmed' | 'rejected';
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
  /** What has happened to each claim, so copies on different devices can be put together. Missing on older records. */
  claimLog?: ClaimEvent[];
  /** A registrar's opinion of the number. Read it with `verdictOn`, which checks that it still applies. */
  verdict?: Verdict;
  createdAt: string;
  updatedAt: string;
}
/** `pending` is a decision undone. Only a withdrawal comes from the claimant: the rest are a registrar's. */
export type ClaimResult = 'confirmed' | 'rejected' | 'pending' | 'released' | 'withdrawn';
/** `claimAt` is the `at` of the claim it's about. */
export interface ClaimEvent { claimAt: string; result: ClaimResult; at: string; reason?: string }

/** `commission` is the number it's about. `undone` is kept so that undoing it carries to other devices. */
export interface Verdict { result: 'genuine' | 'wrong' | 'undone'; note: string; at: string; commission: string }

export interface Photo { id: string; carId: string; blob: Blob; addedAt: string }

export type CarDetails = Omit<Car, 'id' | 'claim' | 'claimLog' | 'verdict' | 'createdAt' | 'updatedAt'>;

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
