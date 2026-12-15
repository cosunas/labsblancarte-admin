import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";

// Cliente de blancarte-api /admin. Sesión como en Licon:
//   - access token (JWT de 15 min) solo en memoria: nada en localStorage ni sessionStorage.
//   - refresh token en cookie httpOnly que pone la API (path /admin/auth): el JS
//     de la página no puede leerlo. POST /auth/refresh lo rota y da otro access token.
// Al abrir el panel y ante un 401 se renueva una sola vez y se reintenta la petición.

export const baseURL = (import.meta.env.VITE_API_URL || "http://localhost:4010").replace(/\/+$/, "");

/** rol "sucursal": solo sus sucursales (migración 033 del API); admin: todo, `sucursales` vacío. */
export type UsuarioSesion = { id: number | null; nombre: string; email?: string; rol: "admin" | "sucursal"; sucursales?: string[] };

let accessToken: string | null = null;
export const getToken = () => accessToken;
export const setToken = (t: string | null) => {
  accessToken = t;
};

/** Se dispara cuando la sesión ya no se puede renovar. */
export const SESION_VENCIDA = "blancarte:sesion-vencida";

export const api = axios.create({ baseURL: `${baseURL}/admin`, withCredentials: true });
// Sin interceptores: para refresh/logout (evita bucles).
const crudo = axios.create({ baseURL: `${baseURL}/admin`, withCredentials: true });

let enCurso: Promise<{ token: string; usuario: UsuarioSesion } | null> | null = null;

/** Renueva el access token con la cookie. Una sola petición aunque la pidan varias a la vez. */
export function refrescar(): Promise<{ token: string; usuario: UsuarioSesion } | null> {
  enCurso ??= crudo
    .post<{ token: string; usuario: UsuarioSesion }>("/auth/refresh")
    .then((r) => {
      setToken(r.data.token);
      return r.data;
    })
    .catch(() => {
      setToken(null);
      return null;
    })
    .finally(() => {
      enCurso = null;
    });
  return enCurso;
}

/** Invitación al panel (sin sesión): correo de la invitación vigente. */
export const leerInvitacion = (token: string) =>
  crudo.get<{ email: string }>("/auth/invitacion", { params: { token } }).then((r) => r.data);

/** Activa la cuenta invitada; la API abre la sesión (cookie) y da el access token. */
export async function activarCuenta(d: { token: string; nombre: string; password: string }) {
  const r = await crudo.post<{ token: string; usuario: UsuarioSesion }>("/auth/activar", d);
  setToken(r.data.token);
  return r.data;
}

export async function cerrarSesion() {
  setToken(null);
  await crudo.post("/auth/logout").catch(() => {});
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const config = err.config as (InternalAxiosRequestConfig & { _reintento?: boolean }) | undefined;
    if (err.response?.status !== 401 || !config || config._reintento || config.url?.includes("/auth/login")) throw err;
    config._reintento = true;
    const s = await refrescar();
    if (!s) {
      window.dispatchEvent(new Event(SESION_VENCIDA));
      throw err;
    }
    config.headers.Authorization = `Bearer ${s.token}`;
    return api(config);
  },
);

/** Mensaje legible de un error de la API. */
export function errorDe(err: unknown, porDefecto = "Algo salió mal"): string {
  if (err instanceof AxiosError) {
    const d = err.response?.data as { error?: string; campos?: { campo: string; mensaje: string }[] } | undefined;
    if (d?.campos?.length) return `${d.error ?? porDefecto}: ${d.campos.map((c) => `${c.campo} (${c.mensaje})`).join(", ")}`;
    if (d?.error) return d.error;
    if (!err.response) return "No hay conexión con la API";
  }
  return porDefecto;
}
