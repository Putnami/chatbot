import {
  Lang,
  layout,
  Meta,
  Outlet,
  Script,
  Title,
  useLoaderData,
} from "@putnami/web";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { SessionUser } from "@/lib/auth";
import { SessionProvider } from "@/lib/auth/client";

import "./globals.css";

const LIGHT_THEME_COLOR = "hsl(0 0% 100%)";
const DARK_THEME_COLOR = "hsl(240deg 10% 3.92%)";
const THEME_COLOR_SCRIPT = `\
(function() {
  var html = document.documentElement;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  function updateThemeColor() {
    var isDark = html.classList.contains('dark');
    meta.setAttribute('content', isDark ? '${DARK_THEME_COLOR}' : '${LIGHT_THEME_COLOR}');
  }
  var observer = new MutationObserver(updateThemeColor);
  observer.observe(html, { attributes: true, attributeFilter: ['class'] });
  updateThemeColor();
})();`;

export default layout().render(function RootLayout() {
  const { user } = useLoaderData<{ user: SessionUser | null }>();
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
      <Meta content="/opengraph-image.png" property="og:image" />
      <Meta content="/twitter-image.png" name="twitter:image" />
      <Script>{THEME_COLOR_SCRIPT}</Script>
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
