// Client calls that replace the server actions of app/(auth)/actions.ts,
// with the same signatures for `useActionState`.

export type LoginActionState = {
  status: "idle" | "in_progress" | "success" | "failed" | "invalid_data";
};

export type RegisterActionState = {
  status:
    | "idle"
    | "in_progress"
    | "success"
    | "failed"
    | "user_exists"
    | "invalid_data";
};

async function submit<T>(path: string, formData: FormData): Promise<T> {
  try {
    const response = await fetch(path, { body: formData, method: "POST" });
    return (await response.json()) as T;
  } catch {
    return { status: "failed" } as T;
  }
}

export const login = (
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> => submit("/api/auth/login", formData);

export const register = (
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> => submit("/api/auth/register", formData);
