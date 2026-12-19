import { callFormAction } from "@/lib/actions/call";

export type LoginActionState = {
  status: "idle" | "in_progress" | "success" | "failed" | "invalid_data";
};

export const login = (
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> => callFormAction("login", formData);

export type RegisterActionState = {
  status:
    | "idle"
    | "in_progress"
    | "success"
    | "failed"
    | "user_exists"
    | "invalid_data";
};

export const register = (
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> => callFormAction("register", formData);
