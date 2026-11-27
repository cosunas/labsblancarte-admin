import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { MessagesSquare, Search } from "lucide-react";
import { toast } from "sonner";
import { conversacionesApi, type Canal, type ConversacionFila } from "@/lib/blancarte";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { useAuth } from "@/auth/AuthContext";
import { cn, formatRelative } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { BorrarConConfirmacion, ErrorState, PageHeader, Pill } from "@/components/ui-kit";
import { Hilo } from "@/components/conversaciones/Hilo";

type Busqueda = { id?: string };

export const Route = createFileRoute("/conversaciones")({
  validateSearch: (s: Record<string, unknown>): Busqueda => (typeof s.id === "string" ? { id: s.id } : {}),
  component: Conversaciones,
});

const CANALES: { valor: "" | Canal; label: string; proximamente?: boolean }[] = [
  { valor: "", label: "Todos" },
  { valor: "livechat", label: "Livechat" },
  { valor: "whatsapp", label: "WhatsApp", proximamente: true },
];

export const tituloConversacion = (c: { nombre: string | null; visitor_id: string }) => c.nombre || `Visitante ${c.visitor_id.slice(0, 8)}`;

function Conversaciones() {
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: "/conversaciones" });
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";
  const [canal, setCanal] = useState<"" | Canal>("");
  const [q, setQ] = useState("");
  const [soloPausa, setSoloPausa] = useState(false);

  const filtros = { canal: canal || undefined, q: q.trim() || undefined, pausado: soloPausa ? "1" : undefined };
  const lista = useQuery({
    queryKey: ["conversaciones", filtros],
    queryFn: () => conversacionesApi.lista(filtros),
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
  });

  // Actividad en cualquier conversación: se refresca la lista (agrupado en 1 s).
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enVivo = usePanelEventos(null, () => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => qc.invalidateQueries({ queryKey: ["conversaciones"] }), 1000);
  });

  const borrar = async (c: { unique_id: string }) => {
    await conversacionesApi.borrar(c.unique_id);
    toast.success("Conversación eliminada");
    if (id === c.unique_id) navigate({ search: {} });
    qc.removeQueries({ queryKey: ["conversacion", c.unique_id] });
    qc.invalidateQueries({ queryKey: ["conversaciones"] });
  };

  return (
    <>
      <PageHeader
        eyebrow="Chat del sitio"
        title="Conversaciones"
        description="Lo que preguntan los pacientes en el chat. Toma una conversación para responder tú: el bot se pausa mientras atiendes."
        actions={
          <span className={cn("flex items-center gap-1.5 text-sm", enVivo ? "text-success" : "text-muted-foreground")}>
            <span className={cn("h-2 w-2 rounded-full", enVivo ? "bg-success" : "bg-muted-foreground")} />
            {enVivo ? "En vivo" : "Reconectando…"}
          </span>
        }
      />

      <div className="flex h-[calc(100dvh-16rem)] min-h-[32rem] overflow-hidden rounded-xl border bg-card shadow-sm lg:h-[calc(100dvh-13.5rem)]">
        <section className={cn("flex w-full shrink-0 flex-col border-r md:w-80 xl:w-96", id && "hidden md:flex")}>
          <div className="space-y-3 border-b p-3">
            <div className="flex gap-1 rounded-lg bg-muted p-1">
              {CANALES.map((c) => (
                <button
                  key={c.label}
                  onClick={() => setCanal(c.valor)}
                  className={cn("flex-1 rounded-md px-2 py-1 text-sm font-semibold", canal === c.valor ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
                  title={c.proximamente ? "WhatsApp se conecta más adelante" : undefined}
                >
                  {c.label}
                  {c.proximamente && <span className="ml-1 text-[0.65rem] font-normal text-muted-foreground">pronto</span>}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nombre, teléfono o texto" className="pl-9" />
            </div>
            <label className="flex items-center justify-between text-sm text-muted-foreground">
              Solo con bot en pausa
              <Switch checked={soloPausa} onCheckedChange={setSoloPausa} />
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {lista.error && (
              <div className="p-3">
                <ErrorState error={lista.error} />
              </div>
            )}
            {lista.isLoading && <p className="p-4 text-sm text-muted-foreground">Cargando…</p>}
            {lista.data?.length === 0 && (
              <p className="p-6 text-center text-sm text-muted-foreground">{canal === "whatsapp" ? "WhatsApp aún no está conectado." : "No hay conversaciones."}</p>
            )}
            {lista.data?.map((c) => (
              <Fila key={c.unique_id} c={c} activa={id === c.unique_id} esAdmin={esAdmin} onAbrir={() => navigate({ search: { id: c.unique_id } })} onBorrar={() => borrar(c)} />
            ))}
          </div>
        </section>

        <section className={cn("min-w-0 flex-1", !id && "hidden md:block")}>
          {id ? (
            <Hilo key={id} id={id} onCerrar={() => navigate({ search: {} })} onBorrar={esAdmin ? () => borrar({ unique_id: id }) : undefined} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <MessagesSquare className="h-8 w-8" />
              <p className="text-sm">Elige una conversación para verla o responder.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function Fila({ c, activa, esAdmin, onAbrir, onBorrar }: { c: ConversacionFila; activa: boolean; esAdmin: boolean; onAbrir: () => void; onBorrar: () => Promise<void> }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onAbrir}
      onKeyDown={(e) => e.key === "Enter" && onAbrir()}
      className={cn("group flex gap-2 border-b border-l-2 border-l-transparent px-3 py-3 hover:bg-muted/50", activa && "border-l-brand-accent bg-info-soft hover:bg-info-soft")}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-semibold text-brand-ink">{tituloConversacion(c)}</p>
          <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(c.updated_at)}</span>
        </div>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">
          {c.ultimo_role === "assistant" ? "↪ " : ""}
          {(c.ultimo_texto ?? "").replace(/\[\[[^\]]*\]\]/g, "") || "—"}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Pill>{c.canal === "whatsapp" ? "WhatsApp" : "Livechat"}</Pill>
          {c.bot_pausado && <Pill tono="warning">Bot en pausa</Pill>}
          <span className="text-xs text-muted-foreground">{c.preguntas} mensajes</span>
        </div>
      </div>
      {esAdmin && (
        <div className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <BorrarConConfirmacion
            etiqueta="Eliminar conversación"
            titulo="¿Eliminar esta conversación?"
            descripcion={
              <>
                <p>
                  Se borran la conversación de <b>{tituloConversacion(c)}</b> y todos sus mensajes. No se puede deshacer.
                </p>
                <p>Las citas y cotizaciones que salieron de ella se conservan.</p>
              </>
            }
            onConfirmar={onBorrar}
          />
        </div>
      )}
    </div>
  );
}
