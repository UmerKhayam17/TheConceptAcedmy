const MAX_SIDE = 1600;
const MAX_BYTES = 5 * 1024 * 1024;
const KEEP_BELOW = 400 * 1024;
export const BLOG_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Shrinks big photos (e.g. from a phone) so the website loads fast and the upload limit is no problem. */
export async function prepareBlogImage(file: File): Promise<File> {
  if (!BLOG_IMAGE_TYPES.includes(file.type)) throw new Error("Choose a JPG, PNG, WebP or GIF picture.");
  const checked = (f: File) => {
    if (f.size > MAX_BYTES) throw new Error("This picture is too large. Choose one up to 5 MB.");
    return f;
  };
  // Redrawing a GIF would stop its animation.
  if (file.type === "image/gif") return checked(file);

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("This picture could not be opened. It may be damaged.");
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size <= KEEP_BELOW) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.85));
    // Browsers without WebP support return a PNG, which can be bigger than the original.
    if (!blob || blob.size >= file.size) return checked(file);
    return checked(new File([blob], `picture.${blob.type.split("/")[1]}`, { type: blob.type }));
  } finally {
    URL.revokeObjectURL(url);
  }
}
