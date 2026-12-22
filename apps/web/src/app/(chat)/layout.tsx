import { layout, Outlet, Script, useLoaderData } from "@putnami/web";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { AppSidebar } from "@/components/chat/app-sidebar";
import { DataStreamProvider } from "@/components/chat/data-stream-provider";
import { ChatShell } from "@/components/chat/shell";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ActiveChatProvider } from "@/hooks/use-active-chat";
import type { User } from "@/lib/auth";

export default layout().render(function Layout() {
  const { isCollapsed, user } = useLoaderData<{ isCollapsed: boolean; user: User | null }>();
  return (
    <>
      <Script src="https://cdn.jsdelivr.net/pyodide/v0.23.4/full/pyodide.js" />
      <DataStreamProvider>
        <SidebarProvider defaultOpen={!isCollapsed}>
          <AppSidebar user={user ?? undefined} />
          <SidebarInset>
            <Toaster
              position="top-center"
              theme="system"
              toastOptions={{
                className: "!bg-card !text-foreground !border-border/50 !shadow-[var(--shadow-float)]",
              }}
            />
            <Suspense fallback={<div className="flex h-dvh" />}>
              <ActiveChatProvider>
                <ChatShell />
              </ActiveChatProvider>
            </Suspense>
            <Outlet />
          </SidebarInset>
        </SidebarProvider>
      </DataStreamProvider>
    </>
  );
});
