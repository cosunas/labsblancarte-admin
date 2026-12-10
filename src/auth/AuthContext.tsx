import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { SESION_VENCIDA, activarCuenta, api, cerrarSesion, refrescar, setToken, type UsuarioSesion } from "@/lib/api";

export type Usuario = UsuarioSesion;
type Estado = "cargando" | "dentro" | "fuera";

type Ctx = {
  estado: Estado;
  usuario: Usuario | null;
  entrar: (email: string, password: string) => Promise<void>;
  activar: (d: { token: string; nombre: string; password: string }) => Promise<void>;
  salir: () => Promise<void>;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>("cargando");
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  // Al abrir: si la cookie de sesión sigue vigente, se obtiene un access token nuevo.
  useEffect(() => {
    refrescar().then((s) => {
      setUsuario(s?.usuario ?? null);
      setEstado(s ? "dentro" : "fuera");
    });
  }, []);

  useEffect(() => {
    const fuera = () => {
      setUsuario(null);
      setEstado("fuera");
    };
    window.addEventListener(SESION_VENCIDA, fuera);
    return () => window.removeEventListener(SESION_VENCIDA, fuera);
  }, []);

  const entrar = useCallback(async (email: string, password: string) => {
    const r = await api.post<{ token: string; usuario: Usuario }>("/auth/login", { email, password });
    setToken(r.data.token);
    setUsuario(r.data.usuario);
    setEstado("dentro");
  }, []);

  const activar = useCallback(async (d: { token: string; nombre: string; password: string }) => {
    const r = await activarCuenta(d);
    setUsuario(r.usuario);
    setEstado("dentro");
  }, []);

  const salir = useCallback(async () => {
    await cerrarSesion();
    setUsuario(null);
    setEstado("fuera");
  }, []);

  return <AuthCtx.Provider value={{ estado, usuario, entrar, activar, salir }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth fuera de AuthProvider");
  return c;
}
