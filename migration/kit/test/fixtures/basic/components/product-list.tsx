"use client";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { apiBase } from "@/lib/config";

export function ProductList() {
  const pathname = usePathname();
  const { data } = useSession();
  const debug = process.env.NODE_ENV === "development";
  return (
    <div>
      <Image src="/p.png" alt="p" width={10} height={10} />
      {pathname} {data?.user?.email} {String(debug)}
      <a href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/cart`}>cart</a>
      {apiBase}
    </div>
  );
}
