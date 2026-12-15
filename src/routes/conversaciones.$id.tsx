import { createFileRoute, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { conversacionesApi } from "@/lib/blancarte";
import { useAuth } from "@/auth/AuthContext";
import { Hilo } from "@/components/conversaciones/Hilo";

export const Route = createFileRoute("/conversaciones/$id")({
  component: Conversacion,
});

/** Una conversación a pantalla completa (como en Bird): se entra desde la lista y se vuelve a ella. */
function Conversacion() {
  const { id } = Route.useParams();
  const router = useRouter();
  const puedeVolver = useCanGoBack();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";

  // Volver con el historial conserva los filtros y el scroll de la lista.
  const volver = useCallback(() => {
    if (puedeVolver) router.history.back();
    else navigate({ to: esAdmin ? "/conversaciones" : "/calendario" });
  }, [puedeVolver, router, navigate, esAdmin]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      volver();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [volver]);

  const borrar = async () => {
    await conversacionesApi.borrar(id);
    toast.success("Conversación eliminada");
    qc.removeQueries({ queryKey: ["conversacion", id] });
    qc.invalidateQueries({ queryKey: ["conversaciones"] });
    navigate({ to: "/conversaciones", replace: true });
  };

  return (
    <div className="h-[calc(100dvh-7.75rem)] min-h-[28rem] overflow-hidden rounded-xl border bg-card shadow-sm lg:h-[calc(100dvh-5.25rem)]">
      <Hilo key={id} id={id} onCerrar={volver} onBorrar={esAdmin ? borrar : undefined} soloLectura={!esAdmin} />
    </div>
  );
}
