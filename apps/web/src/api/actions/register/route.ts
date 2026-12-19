import { endpoint } from "@putnami/application";
import { z } from "zod";
import { signInUser, verifyCredentials } from "@/lib/auth";
import type { RegisterActionState } from "@/lib/auth/actions";
import { authFormSchema } from "@/lib/auth/form";
import { createUser, getUser } from "@/lib/db/queries";

export const POST = endpoint().handle(
  async (ctx): Promise<RegisterActionState> => {
    try {
      const formData = await ctx.req.formData();
      const validatedData = authFormSchema.parse({
        email: formData.get("email"),
        password: formData.get("password"),
      });

      const [existing] = await getUser(validatedData.email);

      if (existing) {
        return { status: "user_exists" };
      }
      await createUser(validatedData.email, validatedData.password);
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
  }
);
