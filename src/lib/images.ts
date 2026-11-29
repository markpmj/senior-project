// Image rules for project uploads — the same limits the storage bucket enforces
// (supabase/migrations/…_phase2_portfolio.sql), checked first in the browser so
// users get a clear message instead of a failed upload.

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGES_PER_PROJECT = 10;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const ACCEPTED_IMAGE_TYPES = Object.keys(EXTENSIONS).join(",");

/** null when the file is fine, otherwise a message for the user. */
export function imageProblem(file: Pick<File, "name" | "type" | "size">): string | null {
  if (!EXTENSIONS[file.type]) return `${file.name}: use a JPG, PNG or WebP image.`;
  if (file.size > MAX_IMAGE_BYTES) return `${file.name}: images can be at most 10 MB.`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  return null;
}

export function extensionFor(type: string): string {
  const ext = EXTENSIONS[type];
  if (!ext) throw new Error(`Unsupported image type: ${type}`);
  return ext;
}

/** Storage path for a project image: <user id>/<project id>/<random>.<ext> */
export function imagePath(userId: string, projectId: string, type: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${userId}/${projectId}/${random}.${extensionFor(type)}`;
}

/** Pixel size of an image file, or nulls if the browser can't decode it. */
export async function readImageSize(file: Blob): Promise<{ width: number | null; height: number | null }> {
  try {
    if (typeof createImageBitmap !== "function") return { width: null, height: null };
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close?.();
    return size;
  } catch {
    return { width: null, height: null };
  }
}
