import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { errorDe, leerInvitacion } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/activar")({
  validateSearch: (s: Record<string, unknown>): { token?: string } => (typeof s.token === "string" && s.token ? { token: s.token } : {}),
  component: Activar,
});

// Enlace de la invitación por correo: el usuario pone su nombre y su contraseña y entra.
function Activar() {
  const { token } = Route.useSearch();
  const invitacion = useQuery({
    queryKey: ["invitacion", token],
    queryFn: () => leerInvitacion(token!),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
  });

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-ink p-12 text-white lg:flex">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <p className="relative text-sm font-bold uppercase tracking-[0.2em] text-white/60">Laboratorio Blancarte</p>
        <div className="relative">
          <h1 className="text-7xl font-extrabold uppercase leading-[0.9]">
            Bienvenido
            <br />
            al panel
          </h1>
          <p className="mt-6 max-w-md text-lg text-white/75">Crea tu contraseña para entrar. Después entras con tu correo y esta contraseña.</p>
        </div>
        <div className="relative h-1.5 w-24 rounded-full bg-brand-accent" />
      </div>

      <div className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm space-y-6">
          <div>
            <img src="/logo.png" alt="Laboratorio Blancarte" className="h-12 w-auto" />
            <p className="eyebrow mt-6 lg:hidden">Panel de administración</p>
            <h2 className="mt-1 text-3xl font-extrabold uppercase text-brand-ink">Crear contraseña</h2>
          </div>
          {!token || invitacion.error ? (
            <EnlaceInvalido mensaje={token ? errorDe(invitacion.error, "El enlace no es válido.") : "Falta el enlace de la invitación."} />
          ) : invitacion.isLoading || !invitacion.data ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : (
            <Formulario token={token} email={invitacion.data.email} />
          )}
        </div>
      </div>
    </div>
  );
}

function EnlaceInvalido({ mensaje }: { mensaje: string }) {
  return (
    <div className="space-y-4">
      <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{mensaje}</p>
      <p className="text-sm text-muted-foreground">Pide a alguien con acceso al panel que te reenvíe la invitación desde la pestaña Usuarios.</p>
      <Link to="/login" className="text-sm font-semibold text-primary hover:underline">
        Ir a iniciar sesión
      </Link>
    </div>
  );
}

function Formulario({ token, email }: { token: string; email: string }) {
  const { activar } = useAuth();
  const navigate = useNavigate();
  const [nombre, setNombre] = useState("");
  const [password, setPassword] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");
    if (password !== confirmar) return setError("Las contraseñas no coinciden.");
    setEnviando(true);
    try {
      await activar({ token, nombre: nombre.trim(), password });
      await navigate({ to: "/conversaciones", replace: true });
    } catch (err) {
      setError(errorDe(err, "No se pudo activar la cuenta"));
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="email">Correo</Label>
        <Input id="email" type="email" autoComplete="username" value={email} readOnly className="bg-muted" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="nombre">Tu nombre</Label>
        <Input id="nombre" autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} required minLength={2} maxLength={120} autoFocus />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
        <p className="text-xs text-muted-foreground">Mínimo 8 caracteres.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirmar">Confirmar contraseña</Label>
        <Input id="confirmar" type="password" autoComplete="new-password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} required />
      </div>
      {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>}
      <Button type="submit" className="h-11 w-full text-base font-semibold" disabled={enviando}>
        {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Crear contraseña y entrar
      </Button>
    </form>
  );
}
