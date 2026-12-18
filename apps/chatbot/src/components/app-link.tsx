"use client";

import type { AnchorHTMLAttributes, MouseEvent, Ref } from "react";
import { useRouter } from "@/lib/navigation";

/**
 * next/link for in-app paths: a plain anchor that navigates client side
 * through the router of lib/navigation (which also follows the address bar
 * moves the chat makes with history.pushState).
 */
export default function Link({
  href,
  onClick,
  ref,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  ref?: Ref<HTMLAnchorElement>;
}) {
  const router = useRouter();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target
    ) {
      return;
    }
    event.preventDefault();
    router.push(href);
  };
  return <a href={href} onClick={handleClick} ref={ref} {...props} />;
}
