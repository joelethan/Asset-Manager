import type { ImgHTMLAttributes } from "react";
import { type ImageSize, responsiveImage } from "@/lib/images";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "width" | "height"> &
  ImageSize & {
    src: string;
    /** Above the fold (e.g. a page header): load straight away instead of lazily */
    priority?: boolean;
  };

/**
 * An <img> that downloads only what is needed: Cloudinary images come resized to the
 * displayed size in the best format, and everything loads lazily unless it's a priority.
 * Width and height are set so the page doesn't jump while it loads.
 */
export function OptimizedImage({ src, width, height = width, fit, faces, priority, alt = "", ...img }: Props) {
  const { src: url, srcSet } = responsiveImage(src, { width, height, fit, faces });
  return (
    <img
      {...img}
      src={url}
      srcSet={srcSet}
      width={width}
      height={height}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      {...(priority ? { fetchpriority: "high" } : {})}
    />
  );
}
