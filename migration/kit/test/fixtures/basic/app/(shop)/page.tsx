import Link from "next/link";
import { ProductList } from "@/components/product-list";

export default function Page() {
  return (
    <main>
      <Link href="/products/a">A</Link>
      <ProductList />
    </main>
  );
}
