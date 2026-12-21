import { endpoint } from "@putnami/application";
import { z } from "zod";
import { signInUser, verifyCredentials } from "@/lib/auth";
import { authFormSchema } from "@/lib/auth/form";

// The `login` server action of app/(auth)/actions.ts, as an endpoint.
export const POST = endpoint().handle(async (ctx) => {
  const formData = await ctx.req.formData();
  try {
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const user = await verifyCredentials(
      validatedData.email,
      validatedData.password
    );
    if (!user) {
      return { status: "failed" };
    }
    signInUser(user);

    return { status: "success" };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { status: "invalid_data" };
    }

    return { status: "failed" };
  }
});
