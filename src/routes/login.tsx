import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { errorDe } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/login")({ component: Login });

// Mismo esquema que el login de asset-admin: panel de marca a la izquierda y formulario a la derecha.
function Login() {
  const { entrar } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      await entrar(email.trim(), password);
      await navigate({ to: "/conversaciones", replace: true });
    } catch (err) {
      setError(errorDe(err, "No se pudo iniciar sesión"));
    } finally {
      setEnviando(false);
    }
  };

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
            Panel de
            <br />
            administración
          </h1>
          <p className="mt-6 max-w-md text-lg text-white/75">
            Conversaciones del chat, citas, pacientes y el catálogo de estudios. Lo que cambies aquí lo ven el sitio y el asistente al momento.
          </p>
        </div>
        <div className="relative h-1.5 w-24 rounded-full bg-brand-accent" />
      </div>

      <div className="flex items-center justify-center bg-background p-6">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-6">
          <div>
            <img src="/logo.png" alt="Laboratorio Blancarte" className="h-12 w-auto" />
            <p className="eyebrow mt-6 lg:hidden">Panel de administración</p>
            <h2 className="mt-1 text-3xl font-extrabold uppercase text-brand-ink">Iniciar sesión</h2>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Correo</Label>
            <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" className="h-11 w-full text-base font-semibold" disabled={enviando}>
            {enviando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Entrar
          </Button>
        </form>
      </div>
    </div>
  );
}
