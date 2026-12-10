/** crypto.randomUUID only exists on secure pages, so it's missing when testing from a phone over http. */
export const newId = (): string =>
  crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
