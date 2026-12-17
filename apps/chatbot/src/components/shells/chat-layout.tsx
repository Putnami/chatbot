import { type ReactNode, Suspense, useEffect } from "react";
import { Toaster } from "sonner";
import { AppSidebar } from "@/components/chat/app-sidebar";
import { DataStreamProvider } from "@/components/chat/data-stream-provider";
import { ChatShell } from "@/components/chat/shell";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ActiveChatProvider } from "@/hooks/use-active-chat";
import type { SessionUser } from "@/lib/auth/types";

const PYODIDE_SRC = "https://cdn.jsdelivr.net/pyodide/v0.23.4/full/pyodide.js";

/** Loads Pyodide once the page is idle, as next/script's lazyOnload did. */
function LazyPyodide() {
  useEffect(() => {
    if (document.querySelector(`script[src="${PYODIDE_SRC}"]`)) {
      return;
    }
    const load = () => {
      const script = document.createElement("script");
      script.src = PYODIDE_SRC;
      script.async = true;
      document.body.appendChild(script);
    };
    if (document.readyState === "complete") {
      load();
    } else {
      window.addEventListener("load", load, { once: true });
    }
  }, []);
  return null;
}

/** The shell of the (chat) pages, the layout of app/(chat) in Next.js. */
export function ChatLayout({
  children,
  isCollapsed,
  user,
}: {
  children: ReactNode;
  isCollapsed: boolean;
  user: SessionUser | null;
}) {
  return (
    <>
      <LazyPyodide />
      <DataStreamProvider>
        <SidebarProvider defaultOpen={!isCollapsed}>
          <AppSidebar user={user ?? undefined} />
          <SidebarInset>
            <Toaster
              position="top-center"
              theme="system"
              toastOptions={{
                className:
                  "!bg-card !text-foreground !border-border/50 !shadow-[var(--shadow-float)]",
              }}
            />
            <Suspense fallback={<div className="flex h-dvh" />}>
              <ActiveChatProvider>
                <ChatShell />
              </ActiveChatProvider>
            </Suspense>
            {children}
          </SidebarInset>
        </SidebarProvider>
      </DataStreamProvider>
    </>
  );
}
