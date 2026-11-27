import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { CalendarDays, FlaskConical, LogOut, MessagesSquare, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";

const NAV = [
  { to: "/conversaciones", label: "Conversaciones", icon: MessagesSquare },
  { to: "/calendario", label: "Calendario", icon: CalendarDays },
  { to: "/pacientes", label: "Pacientes", icon: Users },
  { to: "/servicios", label: "Servicios", icon: FlaskConical },
] as const;

export function AppLayout({ children }: { children: ReactNode }) {
  const { usuario, salir } = useAuth();
  return (
    <div className="flex h-screen flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-6 bg-sidebar px-4 text-sidebar-foreground">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="" className="h-8 w-8 rounded bg-white object-contain p-0.5" />
          <div className="hidden leading-tight md:block">
            <p className="text-sm font-semibold text-white">Lab. Blancarte</p>
            <p className="text-xs">Administración</p>
          </div>
        </div>
        <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors hover:bg-white/5 hover:text-white"
              activeProps={{ className: "bg-sidebar-active text-sidebar-active-foreground hover:bg-sidebar-active" }}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right leading-tight sm:block">
            <p className="text-sm text-white">{usuario?.nombre}</p>
            <p className="text-xs capitalize">{usuario?.rol}</p>
          </div>
          <button onClick={salir} className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs hover:bg-white/5 hover:text-white" title="Cerrar sesión">
            <LogOut className="h-4 w-4" />
            <span className="hidden lg:inline">Salir</span>
          </button>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">{children}</main>
    </div>
  );
}

/** Encabezado de cada página. */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b bg-card px-6 py-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
