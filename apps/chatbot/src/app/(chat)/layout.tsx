import { layout, Outlet, Script, useLoaderData } from "@putnami/web";
import { Toaster } from "sonner";
import { AppSidebar } from "@/components/chat/app-sidebar";
import { DataStreamProvider } from "@/components/chat/data-stream-provider";
import { ChatShell } from "@/components/chat/shell";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ActiveChatProvider } from "@/hooks/use-active-chat";
import { useSession } from "@/lib/auth/client";

export default layout().render(function ChatLayout() {
  const { sidebarOpen } = useLoaderData<{ sidebarOpen: boolean }>();
  const { data: session } = useSession();

  return (
    <>
      <Script
        async
        src="https://cdn.jsdelivr.net/pyodide/v0.23.4/full/pyodide.js"
      />
      <DataStreamProvider>
        <SidebarProvider defaultOpen={sidebarOpen}>
          <AppSidebar user={session?.user} />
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
            <Outlet />
          </SidebarInset>
        </SidebarProvider>
      </DataStreamProvider>
    </>
  );
});
