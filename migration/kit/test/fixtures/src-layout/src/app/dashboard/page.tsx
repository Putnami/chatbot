import { redirect } from "next/navigation";
import { cache } from "~/lib/cache";
export default function Dashboard() {
  if (!cache) redirect("/");
  return <p>dashboard</p>;
}
