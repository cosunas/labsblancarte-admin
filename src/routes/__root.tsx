import { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/auth/AuthContext";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <AuthProvider>
      <AuthGate />
      <Toaster position="top-right" richColors />
    </AuthProvider>
  ),
  notFoundComponent: () => <p className="p-8 text-muted-foreground">Página no encontrada.</p>,
});

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background">
      <img src="/logo.png" alt="Laboratorio Blancarte" className="h-12 w-auto object-contain" />
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  );
}

function AuthGate() {
  const { estado } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const enLogin = pathname === "/login";

  useEffect(() => {
    if (estado === "fuera" && !enLogin) navigate({ to: "/login" });
    // Al entrar desde el formulario navega el propio login; aquí solo "/" y un login con sesión ya abierta.
    if (estado === "dentro" && (enLogin || pathname === "/")) navigate({ to: "/conversaciones", replace: true });
  }, [estado, enLogin, pathname, navigate]);

  if (estado === "cargando") return <Splash />;
  if (estado === "fuera") return enLogin ? <Outlet /> : <Splash />;
  if (enLogin) return <Outlet />;
  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  );
}
