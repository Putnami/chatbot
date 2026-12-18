import { Link as RouterLink } from "@putnami/web";
import type { AnchorHTMLAttributes, ReactNode } from "react";

// `next/link`: in-app paths go through the router of @putnami/web, absolute
// URLs stay plain anchors.

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  children?: ReactNode;
  href: string;
  prefetch?: boolean;
};

export default function Link({
  href,
  prefetch: _prefetch,
  ...props
}: LinkProps) {
  if (/^[a-z]+:\/\//i.test(href)) {
    return <a href={href} {...props} />;
  }
  return <RouterLink to={href} {...props} />;
}
