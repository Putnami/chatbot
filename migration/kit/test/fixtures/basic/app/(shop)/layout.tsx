import { cookies } from "next/headers";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value;
  return <div data-theme={theme}>{children}</div>;
}
