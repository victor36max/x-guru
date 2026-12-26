import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "../components/app-shell";
import { LiveEventsProvider } from "../lib/live-events";

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  return (
    <LiveEventsProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </LiveEventsProvider>
  );
}
