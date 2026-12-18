// Client stubs of the auth server actions (src/server/auth-actions.ts).
import { callServerAction } from "@/lib/actions/call";
import type {
  LoginActionState,
  RegisterActionState,
} from "@/server/auth-actions";

export type {
  LoginActionState,
  RegisterActionState,
} from "@/server/auth-actions";

export function login(
  _: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  return callServerAction<LoginActionState>("login", formData);
}

export function register(
  _: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> {
  return callServerAction<RegisterActionState>("register", formData);
}
