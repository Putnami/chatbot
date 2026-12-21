import { Lang, layout, Meta, Outlet, Title, useLoaderData } from "@putnami/web";
import { useEffect } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SessionProvider, type User } from "@/lib/auth/client";

import "./globals.css";

const LIGHT_THEME_COLOR = "hsl(0 0% 100%)";
const DARK_THEME_COLOR = "hsl(240deg 10% 3.92%)";

// The inline theme-color script of the Next.js layout, as an effect.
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
  const { user } = useLoaderData<{ user: User | null }>();
  useThemeColor();

  return (
    <>
      <Lang>en</Lang>
      <Title>Next.js Chatbot Template</Title>
      <Meta
        content="Next.js chatbot template using the AI SDK."
        name="description"
      />
      <Meta content="/opengraph-image.png" property="og:image" />
      <Meta content="/twitter-image.png" name="twitter:image" />
      <div className="antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          disableTransitionOnChange
          enableSystem
        >
          <SessionProvider user={user}>
            <TooltipProvider>
              <Outlet />
            </TooltipProvider>
          </SessionProvider>
        </ThemeProvider>
      </div>
    </>
  );
});
