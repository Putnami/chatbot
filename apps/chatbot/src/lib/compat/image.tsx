// A plain <img> with the props of next/image the app uses: Putnami has no
// image optimizer, so the browser loads the source as is.
import type { ImgHTMLAttributes } from "react";

type ImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
  alt: string;
  fill?: boolean;
  priority?: boolean;
  quality?: number;
  unoptimized?: boolean;
};

export default function Image({
  alt,
  fill,
  priority: _priority,
  quality: _quality,
  unoptimized: _unoptimized,
  style,
  ...props
}: ImageProps) {
  return (
    // biome-ignore lint/performance/noImgElement: this is the <img> next/image rendered, without its optimizer
    <img
      {...props}
      alt={alt}
      style={
        fill
          ? {
              height: "100%",
              inset: 0,
              position: "absolute",
              width: "100%",
              ...style,
            }
          : style
      }
    />
  );
}
