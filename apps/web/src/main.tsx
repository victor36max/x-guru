import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import "./index.css";
import { routeTree } from "./routeTree.gen";

export function createAppRouter() {
  return createRouter({ routeTree });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

export function mountApp(rootElement: Element | null = document.querySelector("#root")): Root {
  if (rootElement === null) {
    throw new Error("Root element #root not found");
  }

  const queryClient = new QueryClient();
  const router = createAppRouter();
  const root = createRoot(rootElement);

  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );

  return root;
}

/* v8 ignore start -- automatic DOM boot is exercised by Playwright E2E */
if (import.meta.env.MODE !== "test") {
  mountApp();
}
/* v8 ignore stop */
