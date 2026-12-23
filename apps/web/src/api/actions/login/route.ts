import { endpoint } from "@putnami/application";
import { z } from "zod";
import { authFormSchema, type LoginActionState } from "@/app/(auth)/actions";
import { signInUser, verifyCredentials } from "@/lib/auth";

// The `login` server action, as an endpoint.
export const POST = endpoint().handle(async (ctx) => {
  try {
    const formData = await ctx.req.formData();
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const user = await verifyCredentials(
      validatedData.email,
      validatedData.password
    );
    if (!user) {
      return Response.json({ status: "failed" } satisfies LoginActionState);
    }
    signInUser(user);
    return Response.json({ status: "success" } satisfies LoginActionState);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({
        status: "invalid_data",
      } satisfies LoginActionState);
    }
    return Response.json({ status: "failed" } satisfies LoginActionState);
  }
});
