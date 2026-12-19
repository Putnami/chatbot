import { type ReactNode, useEffect } from "react";
import { Toaster } from "sonner";
import { AppSidebar } from "@/components/chat/app-sidebar";
import { DataStreamProvider } from "@/components/chat/data-stream-provider";
import { ChatShell } from "@/components/chat/shell";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ActiveChatProvider } from "@/hooks/use-active-chat";
import type { User } from "@/lib/auth";
import { useSession } from "@/lib/auth/client";

const PYODIDE_SRC = "https://cdn.jsdelivr.net/pyodide/v0.23.4/full/pyodide.js";

// next/script with strategy="lazyOnload": load pyodide once the page loaded.
function usePyodideScript() {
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
}

// The (chat) group layout. Putnami gap: route group layouts do not nest by
// group in this release, so the root layout renders this shell for the chat
// pages.
export function ChatLayout({
  children,
  isCollapsed,
  user,
}: {
  children: ReactNode;
  isCollapsed: boolean;
  user: User | null;
}) {
  usePyodideScript();
  // next-auth's router.refresh() re-rendered the layout with the new user;
  // here the session context holds it once the login page updated it.
  const { data } = useSession();
  const currentUser = data?.user ?? user;

  return (
    <DataStreamProvider>
      <SidebarProvider defaultOpen={!isCollapsed}>
        <AppSidebar user={currentUser ?? undefined} />
        <SidebarInset>
          <Toaster
            position="top-center"
            theme="system"
            toastOptions={{
              className:
                "!bg-card !text-foreground !border-border/50 !shadow-[var(--shadow-float)]",
            }}
          />
          <ActiveChatProvider>
            <ChatShell />
          </ActiveChatProvider>
          {children}
        </SidebarInset>
      </SidebarProvider>
    </DataStreamProvider>
  );
}
