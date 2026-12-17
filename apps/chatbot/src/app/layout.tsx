import { Lang, layout, Meta, Outlet, Title, useLoaderData } from "@putnami/web";
import { useEffect } from "react";
import { AuthLayout } from "@/components/shells/auth-layout";
import { ChatLayout } from "@/components/shells/chat-layout";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SessionProvider } from "@/lib/auth/client";
import { usePathname } from "@/lib/compat/navigation";
import type { Session } from "@/lib/auth/types";

import "./globals.css";

const AUTH_PAGES = new Set(["/login", "/register"]);

const LIGHT_THEME_COLOR = "hsl(0 0% 100%)";
const DARK_THEME_COLOR = "hsl(240deg 10% 3.92%)";

/** Keeps <meta name="theme-color"> in step with the theme's class on <html>. */
function ThemeColor() {
  useEffect(() => {
    const html = document.documentElement;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    const update = () => {
      const isDark = html.classList.contains("dark");
      meta?.setAttribute("content", isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
    };
    const observer = new MutationObserver(update);
    observer.observe(html, { attributeFilter: ["class"], attributes: true });
    update();
    return () => observer.disconnect();
  }, []);
  return null;
}

export default layout().render(function RootLayout() {
  const { isCollapsed, session } = useLoaderData<{
    isCollapsed: boolean;
    session: Session | null;
  }>();
  const pathname = usePathname();
  // Putnami keys a layout by its URL path, so the (auth) and (chat) group
  // layouts of Next.js would both sit on "/": the root layout picks the shell.
  const isAuthPage = AUTH_PAGES.has(pathname);

  return (
    <>
      <Lang>en</Lang>
      <Title>Next.js Chatbot Template</Title>
      <Meta
        content="Next.js chatbot template using the AI SDK."
        name="description"
      />
      <Meta content="width=device-width, initial-scale=1, maximum-scale=1" name="viewport" />
      <Meta content="/opengraph-image.png" property="og:image" />
      <Meta content="/twitter-image.png" name="twitter:image" />
      <ThemeColor />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        disableTransitionOnChange
        enableSystem
      >
        <SessionProvider session={session}>
          <TooltipProvider>
            <div className="antialiased">
              {isAuthPage ? (
                <AuthLayout>
                  <Outlet />
                </AuthLayout>
              ) : (
                <ChatLayout
                  isCollapsed={isCollapsed}
                  user={session?.user ?? null}
                >
                  <Outlet />
                </ChatLayout>
              )}
            </div>
          </TooltipProvider>
        </SessionProvider>
      </ThemeProvider>
    </>
  );
});
