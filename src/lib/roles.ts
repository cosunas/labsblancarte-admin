import type { UsuarioSesion } from "@/lib/api";

// Roles del panel (migración 033 del API). El API es quien hace cumplir el alcance; aquí solo se oculta.
// Usuario de sucursal: Calendario, Pacientes, Servicios (solo lectura) y Pagos (solo estado), más la
// conversación de una cita suya en solo lectura (hasta 1 h después de la cita).

export const esAdmin = (u: UsuarioSesion | null | undefined) => u?.rol === "admin";

const RUTAS_SUCURSAL = ["/calendario", "/pacientes", "/servicios", "/pagos"];

/** Página de inicio según el rol. */
export const inicioDe = (u: UsuarioSesion | null | undefined) => (esAdmin(u) ? "/conversaciones" : "/calendario");

/** ¿Puede abrir esta ruta? (/conversaciones/:id sí: el API decide si esa conversación está a su alcance). */
export function rutaPermitida(u: UsuarioSesion | null | undefined, pathname: string) {
  if (esAdmin(u)) return true;
  if (pathname.startsWith("/conversaciones/")) return true;
  return RUTAS_SUCURSAL.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}
