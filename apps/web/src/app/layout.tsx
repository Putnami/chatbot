import {
  Lang,
  layout,
  Meta,
  Outlet,
  Title,
  useLoaderData,
  useLocation,
} from "@putnami/web";
import { useEffect } from "react";
import { AuthLayout } from "@/components/layouts/auth-layout";
import { ChatLayout } from "@/components/layouts/chat-layout";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { User } from "@/lib/auth";
import { SessionProvider } from "@/lib/auth/client";
import { useHydrated } from "@/lib/use-hydrated";

import "../lib/globals.css";

const LIGHT_THEME_COLOR = "hsl(0 0% 100%)";
const DARK_THEME_COLOR = "hsl(240deg 10% 3.92%)";

// The inline theme-color script of the Next.js layout, as an effect: the
// page CSP blocks inline scripts.
function useThemeColor() {
  useEffect(() => {
    const html = document.documentElement;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    const themeMeta = meta;
    const updateThemeColor = () => {
      const isDark = html.classList.contains("dark");
      themeMeta.setAttribute(
        "content",
        isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
      );
    };
    const observer = new MutationObserver(updateThemeColor);
    observer.observe(html, { attributeFilter: ["class"], attributes: true });
    updateThemeColor();
    return () => observer.disconnect();
  }, []);
}

export default layout().render(function RootLayout() {
  const { isCollapsed, user } = useLoaderData<{
    isCollapsed: boolean;
    user: User | null;
  }>();
  const { pathname } = useLocation();
  useThemeColor();
  const isAuthPage = pathname === "/login" || pathname === "/register";
  const hydrated = useHydrated({ settle: true });

  return (
    <>
      <Lang>en</Lang>
      <Title>Next.js Chatbot Template</Title>
      <Meta
        content="Next.js chatbot template using the AI SDK."
        name="description"
      />
      <Meta
        content="width=device-width, initial-scale=1, maximum-scale=1"
        name="viewport"
      />
      <Meta
        content="https://chat.vercel.ai/opengraph-image.png"
        property="og:image"
      />
      <Meta
        content="https://chat.vercel.ai/twitter-image.png"
        name="twitter:image"
      />
      {/* Putnami gap: the client router hydrates only after the window load
          event (its route modules load through import()). Until then the
          controls are disabled, so a click is not lost on markup React has
          not attached to yet. */}
      <fieldset
        className="contents m-0 min-w-0 border-0 p-0 antialiased"
        disabled={!hydrated}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          disableTransitionOnChange
          enableSystem
        >
          <SessionProvider user={user}>
            <TooltipProvider>
              {isAuthPage ? (
                <AuthLayout>
                  <Outlet />
                </AuthLayout>
              ) : (
                <ChatLayout isCollapsed={isCollapsed} user={user}>
                  <Outlet />
                </ChatLayout>
              )}
            </TooltipProvider>
          </SessionProvider>
        </ThemeProvider>
      </fieldset>
    </>
  );
});
