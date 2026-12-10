const MAX = 1600;

/** Shrink to a sensible size. Redrawing also drops the photo's metadata, including where it was taken. */
export async function preparePhoto(file: File): Promise<Blob> {
  let img: ImageBitmap;
  try { img = await createImageBitmap(file); } catch {
    throw new Error(`We couldn’t read ${file.name}. Save it as a JPEG or PNG and try again.`);
  }
  const k = Math.min(1, MAX / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * k);
  canvas.height = Math.round(img.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return new Promise((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error('We couldn’t save that photo.'))), 'image/jpeg', 0.85));
}
