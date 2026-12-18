import { serverActionEndpoint } from "@/lib/actions/server-action";
import { register } from "@/server/auth-actions";

export default serverActionEndpoint((formData: FormData) =>
  register({ status: "idle" }, formData)
);
