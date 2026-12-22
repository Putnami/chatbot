import { endpoint } from "@putnami/application";
import { z } from "zod";
import { signInUser, verifyCredentials } from "@/lib/auth";

// The login server action of app/(auth)/actions.ts, as an endpoint.
const authFormSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

export const POST = endpoint().handle(async (ctx) => {
  try {
    const formData = await ctx.req.formData();
    const validatedData = authFormSchema.parse({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    const user = await verifyCredentials(validatedData.email, validatedData.password);
    if (!user) {
      return Response.json({ status: "failed" });
    }
    signInUser(user);

    return Response.json({ status: "success" });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ status: "invalid_data" });
    }

    return Response.json({ status: "failed" });
  }
});
