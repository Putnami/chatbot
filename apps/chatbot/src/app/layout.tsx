import {
  layout,
  Meta,
  Outlet,
  Script,
  Title,
  useLoaderData,
} from "@putnami/web";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SessionProvider } from "@/lib/auth/client";
import type { Session } from "@/lib/auth/types";

import "./globals.css";

// Was app/layout.tsx: metadata, viewport, fonts and providers. The theme
// color script moved to public/theme-color.js (the page CSP allows no inline
// script of the app's own).

export default layout().render(function RootLayout() {
  const { session } = useLoaderData<{ session: Session | null }>();

  return (
    <>
      <Title>Next.js Chatbot Template</Title>
      <Meta
        content="Next.js chatbot template using the AI SDK."
        name="description"
      />
      <Meta
        content="width=device-width, initial-scale=1, maximum-scale=1"
        name="viewport"
      />
      <Meta content="/opengraph-image.png" property="og:image" />
      <Meta content="summary_large_image" name="twitter:card" />
      <Meta content="/twitter-image.png" name="twitter:image" />
      <Script src="/theme-color.js" />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        disableTransitionOnChange
        enableSystem
      >
        <SessionProvider session={session}>
          <TooltipProvider>
            <Outlet />
          </TooltipProvider>
        </SessionProvider>
      </ThemeProvider>
    </>
  );
});
