import type { ImgHTMLAttributes } from "react";

// `next/image` as a plain <img>: no optimizer outside Next.js.
type ImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  alt: string;
  src: string;
  priority?: boolean;
  unoptimized?: boolean;
};

export default function Image({
  alt,
  priority: _priority,
  unoptimized: _unoptimized,
  ...props
}: ImageProps) {
  // biome-ignore lint/performance/noImgElement: no image optimizer here
  return <img alt={alt} decoding="async" loading="lazy" {...props} />;
}
