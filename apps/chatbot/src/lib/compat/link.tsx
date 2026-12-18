// `Link` with the `href` prop of next/link, on the Link of @putnami/web.
import { Link as RouterLink } from "@putnami/web";
import type { ComponentProps } from "react";

type LinkProps = Omit<ComponentProps<typeof RouterLink>, "to" | "prefetch"> & {
  href: string;
  prefetch?: boolean;
};

export default function Link({
  href,
  prefetch: _prefetch,
  ...props
}: LinkProps) {
  return <RouterLink to={href} {...props} />;
}
