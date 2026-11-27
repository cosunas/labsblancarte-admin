import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { SESION_VENCIDA, api, getToken, setToken } from "@/lib/api";

export type Usuario = { id: number | null; nombre: string; email?: string; rol: "admin" | "asesor" };
type Estado = "cargando" | "dentro" | "fuera";

type Ctx = {
  estado: Estado;
  usuario: Usuario | null;
  entrar: (email: string, password: string) => Promise<void>;
  salir: () => void;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>(getToken() ? "cargando" : "fuera");
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  useEffect(() => {
    if (!getToken()) return;
    api
      .get<{ usuario: Usuario }>("/auth/yo")
      .then((r) => {
        setUsuario(r.data.usuario);
        setEstado("dentro");
      })
      .catch(() => {
        setToken(null);
        setEstado("fuera");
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

  const salir = useCallback(() => {
    setToken(null);
    setUsuario(null);
    setEstado("fuera");
  }, []);

  return <AuthCtx.Provider value={{ estado, usuario, entrar, salir }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth fuera de AuthProvider");
  return c;
}
