import { createFileRoute } from "@tanstack/react-router";

// "/" redirige a /conversaciones (AuthGate en __root.tsx).
export const Route = createFileRoute("/")({ component: () => null });
