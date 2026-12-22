import { Lang, layout, Meta, Outlet, Script, Title, useLoaderData } from '@putnami/web';
import { ThemeProvider } from '@/components/theme-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { User } from '@/lib/auth';
import { SessionProvider } from '@/lib/auth/client';

import './globals.css';

export default layout().render(function RootLayout() {
  const { user } = useLoaderData<{ user: User | null }>();
  return (
    <>
      <Lang>en</Lang>
      <Title>Next.js Chatbot Template</Title>
      <Meta content='Next.js chatbot template using the AI SDK.' name='description' />
      <Meta content='width=device-width, initial-scale=1, maximum-scale=1' name='viewport' />
      <Meta content='/opengraph-image.png' property='og:image' />
      <Meta content='/twitter-image.png' name='twitter:image' />
      <Script src='/theme-color.js' />
      <div className='antialiased'>
        <ThemeProvider attribute='class' defaultTheme='system' disableTransitionOnChange enableSystem>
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
