/**
 * Resizes and compresses a photo in the browser before upload (the API keeps the file as is): longest side ≤ max px,
 * webp (jpeg where the browser cannot encode webp, e.g. older Safari), lower quality until it fits under 1.4 MB.
 */
export async function compressImage(file: File, max = 1200): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image illisible.");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const encode = (type: string, q: number) => new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, q));
  for (const q of [0.82, 0.7, 0.55]) {
    let blob = await encode("image/webp", q);
    if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", q + 0.05);
    if (blob && blob.size <= 1_400_000) return blob;
  }
  throw new Error("Photo trop lourde, même compressée.");
}
