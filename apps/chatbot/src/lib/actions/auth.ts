import type { LoginActionState, RegisterActionState } from "@/lib/auth/form";

export type { LoginActionState, RegisterActionState } from "@/lib/auth/form";

async function submit<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(path, { body: formData, method: "POST" });
  return (await response.json()) as T;
}

// Client calls that replace the server actions of app/(auth)/actions.ts,
// with the same (state, formData) signature useActionState expects.
export function login(
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  return submit<LoginActionState>("/api/auth/login", formData).catch(() => ({
    status: "failed" as const,
  }));
}

export function register(
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> {
  return submit<RegisterActionState>("/api/auth/register", formData).catch(
    () => ({ status: "failed" as const })
  );
}
