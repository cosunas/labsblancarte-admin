import axios, { AxiosError } from "axios";

// Cliente de blancarte-api /admin. El token (JWT de POST /admin/auth/login) vive
// en sessionStorage: se pierde al cerrar la pestaña y dura 12 h en la API.

export const baseURL = (import.meta.env.VITE_API_URL || "http://localhost:4010").replace(/\/+$/, "");
const TOKEN_KEY = "blancarte.admin.token";

export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* sin almacenamiento */
  }
}

/** Se dispara cuando la API responde 401 (sesión vencida). */
export const SESION_VENCIDA = "blancarte:sesion-vencida";

export const api = axios.create({ baseURL: `${baseURL}/admin` });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err: AxiosError) => {
    if (err.response?.status === 401 && !err.config?.url?.includes("/auth/login")) {
      setToken(null);
      window.dispatchEvent(new Event(SESION_VENCIDA));
    }
    return Promise.reject(err);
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
