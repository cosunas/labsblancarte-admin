import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { MessagesSquare, Search } from "lucide-react";
import { conversacionesApi, type Canal } from "@/lib/blancarte";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { cn, formatRelative } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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

function Conversaciones() {
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: "/conversaciones" });
  const qc = useQueryClient();
  const [canal, setCanal] = useState<"" | Canal>("");
  const [q, setQ] = useState("");
  const [soloPausa, setSoloPausa] = useState(false);

  const filtros = { canal: canal || undefined, q: q.trim() || undefined, pausado: soloPausa ? "1" : undefined };
  const { data: lista = [], isLoading } = useQuery({
    queryKey: ["conversaciones", filtros],
    queryFn: () => conversacionesApi.lista(filtros),
    refetchInterval: 60_000,
  });

  // Actividad en cualquier conversación: se refresca la lista (agrupado en 1 s).
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const enVivo = usePanelEventos(null, () => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => qc.invalidateQueries({ queryKey: ["conversaciones"] }), 1000);
  });

  return (
    <div className="flex h-full min-h-0">
      <section className="flex w-80 shrink-0 flex-col border-r bg-card">
        <div className="space-y-3 border-b p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-semibold">Conversaciones</h1>
            <span className={cn("h-2 w-2 rounded-full", enVivo ? "bg-success" : "bg-muted-foreground")} title={enVivo ? "En vivo" : "Sin conexión en vivo"} />
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {CANALES.map((c) => (
              <button
                key={c.label}
                onClick={() => setCanal(c.valor)}
                className={cn("flex-1 rounded-md px-2 py-1 text-xs font-medium", canal === c.valor ? "bg-card shadow-sm" : "text-muted-foreground")}
                title={c.proximamente ? "WhatsApp se conecta más adelante" : undefined}
              >
                {c.label}
                {c.proximamente && <span className="ml-1 text-[0.6rem] text-muted-foreground">pronto</span>}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nombre, teléfono o texto" className="pl-8" />
          </div>
          <label className="flex items-center justify-between text-sm">
            Solo con bot en pausa
            <Switch checked={soloPausa} onCheckedChange={setSoloPausa} />
          </label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading && <p className="p-4 text-sm text-muted-foreground">Cargando…</p>}
          {!isLoading && lista.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">{canal === "whatsapp" ? "WhatsApp aún no está conectado." : "No hay conversaciones."}</p>
          )}
          {lista.map((c) => (
            <button
              key={c.unique_id}
              onClick={() => navigate({ search: { id: c.unique_id } })}
              className={cn("block w-full border-b px-3 py-2.5 text-left hover:bg-muted/60", id === c.unique_id && "bg-info-soft hover:bg-info-soft")}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium">{c.nombre || `Visitante ${c.visitor_id.slice(0, 8)}`}</p>
                <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(c.updated_at)}</span>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {c.ultimo_role === "assistant" ? "↪ " : ""}
                {(c.ultimo_texto ?? "").replace(/\[\[[^\]]*\]\]/g, "") || "—"}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="rounded bg-muted px-1.5 text-[0.65rem] capitalize text-muted-foreground">{c.canal}</span>
                {c.bot_pausado && <span className="rounded bg-warning-soft px-1.5 text-[0.65rem] text-warning-foreground">Bot en pausa</span>}
                <span className="text-[0.65rem] text-muted-foreground">{c.preguntas} msj</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="min-w-0 flex-1">
        {id ? (
          <Hilo key={id} id={id} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <MessagesSquare className="h-8 w-8" />
            <p className="text-sm">Elige una conversación para verla o responder.</p>
          </div>
        )}
      </section>
    </div>
  );
}
