/**
 * Optimized delivery for images stored on Cloudinary. Each URL asks Cloudinary for the best
 * format the browser supports (AVIF/WebP), automatic compression, and the exact size it is
 * shown at (with a 2x version for sharp screens), instead of the full upload.
 * Images from anywhere else are returned unchanged.
 */

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/;

export const isCloudinaryUrl = (url: string | null | undefined): url is string => !!url && CLOUDINARY_UPLOAD.test(url);

export interface ImageSize {
  /** Width shown on screen, in CSS pixels */
  width: number;
  /** Height shown on screen, in CSS pixels (defaults to width) */
  height?: number;
  /** fill: crop to the box (photos). fit: whole image inside the box (logos). */
  fit?: "fill" | "fit";
  /** For fill: keep faces in frame (student photos) */
  faces?: boolean;
}

/** The URL for one size. scale 2 gives the version for high-density screens. */
export function cloudinaryUrl(url: string, { width, height = width, fit = "fill", faces = false }: ImageSize, scale = 1): string {
  const m = CLOUDINARY_UPLOAD.exec(url);
  if (!m) return url;
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  const crop = fit === "fill" ? `c_fill,${faces ? "g_face" : "g_auto"}` : "c_fit";
  return `${m[1]}f_auto,q_auto,${crop},w_${w},h_${h}/${m[2]}`;
}

/** src and srcSet for an <img>: 1x and 2x, so each screen downloads only what it needs. */
export function responsiveImage(url: string, size: ImageSize): { src: string; srcSet?: string } {
  if (!isCloudinaryUrl(url)) return { src: url };
  return { src: cloudinaryUrl(url, size), srcSet: `${cloudinaryUrl(url, size)} 1x, ${cloudinaryUrl(url, size, 2)} 2x` };
}
