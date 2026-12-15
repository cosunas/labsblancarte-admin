// Barra superior igual a la de los paneles de Asset y Atenea: logo, pestañas subrayadas, buscador Ctrl K y sesión.
import { Link, useLocation } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Bell, BellOff, CalendarDays, CreditCard, FlaskConical, LogOut, MessagesSquare, Search, UserCog, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { useAvisosNoLeidos, useNoLeidas, useSonido } from "@/hooks/useNoLeidos";
import { ponerSonido } from "@/lib/aviso";
import { Button } from "@/components/ui/button";
import { CommandPalette } from "@/components/CommandPalette";
import { esAdmin, inicioDe } from "@/lib/roles";

// soloAdmin: los usuarios de sucursal no ven la pestaña (el API tampoco les responde).
export const NAVIGATION = [
  { to: "/conversaciones", label: "Conversaciones", icon: MessagesSquare, soloAdmin: true },
  { to: "/calendario", label: "Calendario", icon: CalendarDays, soloAdmin: false },
  { to: "/pacientes", label: "Pacientes", icon: Users, soloAdmin: false },
  { to: "/servicios", label: "Servicios", icon: FlaskConical, soloAdmin: false },
  { to: "/pagos", label: "Pagos", icon: CreditCard, soloAdmin: false },
  { to: "/usuarios", label: "Usuarios", icon: UserCog, soloAdmin: true },
] as const;

/** Pestañas que ve este usuario. */
export function useNavegacion() {
  const { usuario } = useAuth();
  const admin = esAdmin(usuario);
  return NAVIGATION.filter((n) => admin || !n.soloAdmin);
}

const claseTab =
  "flex items-center gap-2 border-b-2 border-transparent px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground";
const claseTabActiva = "border-brand-accent text-foreground";

function Tabs() {
  const { usuario } = useAuth();
  const noLeidas = useNoLeidas(esAdmin(usuario)).data?.conversaciones ?? 0;
  const navegacion = useNavegacion();
  return (
    <>
      {navegacion.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className={claseTab} activeProps={{ className: claseTabActiva }}>
          <Icon className="h-4 w-4" />
          {label}
          {to === "/conversaciones" && noLeidas > 0 && (
            <span
              className="min-w-5 rounded-full bg-danger px-1.5 text-center text-xs font-bold leading-5 text-white tabular-nums"
              aria-label={`${noLeidas} sin leer`}
            >
              {noLeidas > 99 ? "99+" : noLeidas}
            </span>
          )}
        </Link>
      ))}
    </>
  );
}

function BotonSonido() {
  const activo = useSonido();
  const Icono = activo ? Bell : BellOff;
  const etiqueta = activo ? "Silenciar aviso de mensajes nuevos" : "Activar sonido de mensajes nuevos";
  return (
    <Button variant="ghost" size="sm" onClick={() => ponerSonido(!activo)} aria-label={etiqueta} title={etiqueta} aria-pressed={activo}>
      <Icono className={activo ? "h-5 w-5" : "h-5 w-5 text-muted-foreground"} />
    </Button>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { usuario, salir } = useAuth();
  const [paleta, setPaleta] = useState(false);
  const admin = esAdmin(usuario);
  useAvisosNoLeidos(admin);
  // Con una conversación abierta el hilo usa todo el ancho y casi todo el alto.
  const enHilo = useLocation({ select: (l) => l.pathname.startsWith("/conversaciones/") });
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex-none border-b border-border bg-card">
        <div className="flex h-16 items-center gap-6 px-4 sm:px-6">
          <Link to={inicioDe(usuario)} className="flex flex-none items-center gap-2.5" aria-label="Panel Blancarte · Inicio">
            <img src="/logo.png" alt="Laboratorio Blancarte" className="h-9 w-auto" />
            <span className="hidden border-l border-border pl-2.5 text-lg font-bold uppercase leading-none tracking-wide text-brand-ink xl:inline">Panel</span>
          </Link>
          <nav className="hidden h-full lg:flex">
            <Tabs />
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaleta(true)}
              className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <Search className="h-4 w-4" />
              <span className="hidden sm:inline">Buscar o ir a…</span>
              <kbd className="hidden rounded border border-border px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
            </button>
            {admin && <BotonSonido />}
            <span className="hidden max-w-[180px] truncate text-sm text-muted-foreground lg:inline" title={admin ? "Administrador" : "Sucursal"}>
              {usuario?.nombre}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void salir()} aria-label="Cerrar sesión" title="Cerrar sesión">
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
        {/* Móvil: la navegación pasa a su propia fila con scroll */}
        <nav className="flex h-10 overflow-x-auto border-t border-border px-1 lg:hidden">
          <Tabs />
        </nav>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <div
          className={
            enHilo
              ? "flex min-h-full w-full flex-col px-2 py-2 sm:px-3"
              : "mx-auto flex min-h-full w-full max-w-[1400px] flex-col px-4 py-6 sm:px-6"
          }
        >
          {children}
        </div>
      </main>
      <CommandPalette open={paleta} onOpenChange={setPaleta} />
    </div>
  );
}
