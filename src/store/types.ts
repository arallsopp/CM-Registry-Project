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
  /** The latest thing to happen to each claim. Missing on older records. */
  claimLog?: ClaimEvent[];
  /** Whether a registrar accepts the car. Read it with `verdictOn`, which checks that it still applies. */
  verdict?: Verdict;
  /** The owner agrees to show it to other members. */
  publish?: boolean;
  /** Whether it's taxed or SORN, according to its owner. */
  road?: Road;
  /** Membership number of whoever added it, or empty for a registrar. Missing on older records. */
  addedBy?: string;
  createdAt: string;
  updatedAt: string;
}
export interface Road { status: 'taxed' | 'sorn'; at: string }

/** `pending` is a decision undone. Only a withdrawal comes from the claimant: the rest are a registrar's. */
export type ClaimResult = 'confirmed' | 'rejected' | 'pending' | 'released' | 'withdrawn';
/** `claimAt` is the `at` of the claim it's about. */
export interface ClaimEvent { claimAt: string; result: ClaimResult; at: string; reason?: string }

/** `genuine` accepts the car and `wrong` rejects it. `commission` is the number the car had. `undone` is only on older records. */
export interface Verdict { result: 'genuine' | 'wrong' | 'undone'; note: string; at: string; commission: string }

export interface Photo { id: string; carId: string; blob: Blob; addedAt: string }

export type CarDetails = Omit<Car, 'id' | 'claim' | 'claimLog' | 'verdict' | 'publish' | 'road' | 'addedBy' | 'createdAt' | 'updatedAt'>;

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
