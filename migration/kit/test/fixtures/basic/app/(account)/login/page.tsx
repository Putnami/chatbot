"use client";
import { useRouter } from "next/navigation";
import Form from "next/form";
import { login } from "@/app/(account)/actions";

export default function LoginPage() {
  const router = useRouter();
  return (
    <Form action={async (data) => { await login(data); router.push("/"); }}>
      <input name="email" />
    </Form>
  );
}
