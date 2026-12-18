"use server";
import { signIn } from "@/auth";

export async function login(formData: FormData) {
  await signIn("credentials", formData);
}

export async function logout() {
  return { ok: true };
}
