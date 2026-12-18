import { z } from "zod";
import { authorizeCredentials } from "@/lib/auth/server";
import { sessionCookie } from "@/lib/auth/session";
import { createUser, getUser } from "@/lib/db/queries";
import { route } from "@/lib/next-compat/route";

// Was the `register` server action of app/(auth)/actions.ts.
const authFormSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
});

export default route(async (request) => {
  try {
    const form = await request.formData();
    const { email, password } = authFormSchema.parse({
      email: form.get("email"),
      password: form.get("password"),
    });
    const [existing] = await getUser(email);
    if (existing) {
      return Response.json({ status: "user_exists" });
    }
    await createUser(email, password);
    const user = await authorizeCredentials(email, password);
    if (!user) {
      return Response.json({ status: "failed" });
    }
    return Response.json(
      { status: "success" },
      { headers: { "set-cookie": sessionCookie(request, user) } }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ status: "invalid_data" });
    }
    return Response.json({ status: "failed" });
  }
});
