// Formerly a "use server" module: the functions keep their names and
// signatures, and post to the endpoints under /api/actions.
import { z } from "zod";

export const authFormSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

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

async function postForm<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(path, { body: formData, method: "POST" });
  return (await response.json()) as T;
}

export const login = (
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> =>
  postForm<LoginActionState>("/api/actions/login", formData);

export const register = (
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> =>
  postForm<RegisterActionState>("/api/actions/register", formData);
