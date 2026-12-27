import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "../components/app-shell";
import { AskAgentProvider } from "../lib/ask-agent-context";
import { LiveEventsProvider } from "../lib/live-events";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  return (
    <LiveEventsProvider>
      <AskAgentProvider>
        <AppShell>
          <Outlet />
        </AppShell>
      </AskAgentProvider>
    </LiveEventsProvider>
  );
}
