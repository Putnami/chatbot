import { serverActionEndpoint } from "@/lib/actions/server-action";
import { login } from "@/server/auth-actions";

export default serverActionEndpoint((formData: FormData) =>
  login({ status: "idle" }, formData)
);
