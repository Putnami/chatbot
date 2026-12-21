// Client stubs of the former server actions: each posts its form to the
// endpoint under src/api/actions/ that holds the action's body.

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

async function postForm<T>(name: string, formData: FormData): Promise<T> {
  const response = await fetch(`/api/actions/${name}`, {
    body: formData,
    credentials: "same-origin",
    method: "POST",
  });
  if (!response.ok) {
    return { status: "failed" } as T;
  }
  return (await response.json()) as T;
}

export const login = (
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> => postForm("login", formData);

export const register = (
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> => postForm("register", formData);
