import { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { inicioDe, rutaPermitida } from "@/lib/roles";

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

// Páginas que se abren sin sesión.
const PUBLICAS = new Set(["/login", "/activar"]);

function AuthGate() {
  const { estado, usuario } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const enLogin = pathname === "/login";
  const publica = PUBLICAS.has(pathname);

  useEffect(() => {
    if (estado === "fuera" && !publica) navigate({ to: "/login" });
    // Al entrar desde el formulario navega el propio login; aquí solo "/" y un login con sesión ya abierta.
    if (estado === "dentro" && (enLogin || pathname === "/")) navigate({ to: inicioDe(usuario), replace: true });
    // Usuario de sucursal en una página de admin (p. ej. /conversaciones o /usuarios): a su inicio.
    else if (estado === "dentro" && !publica && !rutaPermitida(usuario, pathname)) navigate({ to: inicioDe(usuario), replace: true });
  }, [estado, usuario, enLogin, publica, pathname, navigate]);

  if (estado === "cargando") return <Splash />;
  if (estado === "fuera") return publica ? <Outlet /> : <Splash />;
  if (publica) return <Outlet />;
  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  );
}
