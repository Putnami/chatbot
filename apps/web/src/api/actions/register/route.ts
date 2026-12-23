import { endpoint } from "@putnami/application";
import { z } from "zod";
import { authFormSchema, type RegisterActionState } from "@/app/(auth)/actions";
import { signInUser, verifyCredentials } from "@/lib/auth";
import { createUser, getUser } from "@/lib/db/queries";

// The `register` server action, as an endpoint.
export const POST = endpoint().handle(async (ctx) => {
  try {
    const formData = await ctx.req.formData();
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const [existing] = await getUser(validatedData.email);
    if (existing) {
      return Response.json({
        status: "user_exists",
      } satisfies RegisterActionState);
    }
    await createUser(validatedData.email, validatedData.password);
    const user = await verifyCredentials(
      validatedData.email,
      validatedData.password
    );
    if (!user) {
      return Response.json({ status: "failed" } satisfies RegisterActionState);
    }
    signInUser(user);
    return Response.json({ status: "success" } satisfies RegisterActionState);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({
        status: "invalid_data",
      } satisfies RegisterActionState);
    }
    return Response.json({ status: "failed" } satisfies RegisterActionState);
  }
});
