import { endpoint } from "@putnami/application";
import { z } from "zod";
import { signInUser, verifyCredentials } from "@/lib/auth";
import { authFormSchema, type LoginActionState } from "@/lib/auth/form";

// The former `login` server action of app/(auth)/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const formData = await ctx.req.formData();
  let state: LoginActionState;
  try {
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const user = await verifyCredentials(
      validatedData.email,
      validatedData.password
    );
    if (user) {
      signInUser(user);
      state = { status: "success" };
    } else {
      state = { status: "failed" };
    }
  } catch (error) {
    state =
      error instanceof z.ZodError
        ? { status: "invalid_data" }
        : { status: "failed" };
  }
  return Response.json(state);
});
