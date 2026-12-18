import { endpoint } from "@putnami/application";
import { z } from "zod";
import { signInUser, verifyCredentials } from "@/lib/auth";
import { authFormSchema, type RegisterActionState } from "@/lib/auth/form";
import { createUser, getUser } from "@/lib/db/queries";

// The former `register` server action of app/(auth)/actions.ts.
export const POST = endpoint().handle(async (ctx) => {
  const formData = await ctx.req.formData();
  let state: RegisterActionState;
  try {
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const [user] = await getUser(validatedData.email);

    if (user) {
      state = { status: "user_exists" };
    } else {
      await createUser(validatedData.email, validatedData.password);
      const created = await verifyCredentials(
        validatedData.email,
        validatedData.password
      );
      if (created) {
        signInUser(created);
      }
      state = { status: "success" };
    }
  } catch (error) {
    state =
      error instanceof z.ZodError
        ? { status: "invalid_data" }
        : { status: "failed" };
  }
  return Response.json(state);
});
