import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { conversacionesApi, type Canal, type ConversacionFila } from "@/lib/blancarte";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { useAuth } from "@/auth/AuthContext";
import { cn, formatDateTime, formatRelative } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { BorrarConConfirmacion, ErrorState, PageHeader, Pill } from "@/components/ui-kit";
import { EtiquetasPills, nombreWhatsApp, sinMarcas, tituloConversacion, useAhora, ventanaWhatsApp, VentanaPill } from "@/components/conversaciones/util";

type Busqueda = { canal?: Canal; q?: string; pausado?: boolean; noLeidos?: boolean; id?: string };

export const Route = createFileRoute("/conversaciones/")({
  validateSearch: (s: Record<string, unknown>): Busqueda => ({
    canal: s.canal === "livechat" || s.canal === "whatsapp" ? s.canal : undefined,
    q: typeof s.q === "string" && s.q ? s.q : undefined,
    pausado: s.pausado === true || s.pausado === "1" || s.pausado === "true" ? true : undefined,
    noLeidos: s.noLeidos === true || s.noLeidos === "1" || s.noLeidos === "true" ? true : undefined,
    // Enlaces viejos con ?id= abren la conversación en su propia página.
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.id) throw redirect({ to: "/conversaciones/$id", params: { id: search.id }, replace: true });
  },
  component: Conversaciones,
});

const CANALES: { valor?: Canal; label: string }[] = [
  { label: "Todos" },
  { valor: "livechat", label: "Livechat" },
  { valor: "whatsapp", label: "WhatsApp" },
];

const COLUMNAS = "md:grid md:grid-cols-[minmax(0,1fr)_7rem_10rem_6rem_9rem_2.5rem] md:items-center md:gap-4";

function Conversaciones() {
  const { canal, q, pausado, noLeidos } = Route.useSearch();
  const navigate = useNavigate({ from: "/conversaciones/" });
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";
  const ahora = useAhora();

  // El buscador escribe en la URL tras una pausa breve, sin llenar el historial.
  const [texto, setTexto] = useState(q ?? "");
  useEffect(() => {
    const t = setTimeout(() => {
      const nuevo = texto.trim() || undefined;
      if (nuevo !== q) navigate({ search: (s) => ({ ...s, q: nuevo }), replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [texto, q, navigate]);

  const filtros = { canal, q, pausado: pausado ? "1" : undefined, no_leidos: noLeidos ? "1" : undefined };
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
    qc.removeQueries({ queryKey: ["conversacion", c.unique_id] });
    qc.invalidateQueries({ queryKey: ["conversaciones"] });
  };

  return (
    <>
      <PageHeader
        eyebrow="Chat del sitio y WhatsApp"
        title="Conversaciones"
        description="Lo que preguntan los pacientes en el chat y por WhatsApp. Las marcadas en rojo necesitan soporte humano: el bot sigue contestando y quedan hasta arriba hasta que alguien quite la marca. En WhatsApp solo puedes escribir hasta 24 h después del último mensaje del cliente. Si respondes tú, el bot se pausa mientras atiendes."
        actions={
          <span className={cn("flex items-center gap-1.5 text-sm", enVivo ? "text-success" : "text-muted-foreground")}>
            <span className={cn("h-2 w-2 rounded-full", enVivo ? "bg-success" : "bg-muted-foreground")} />
            {enVivo ? "En vivo" : "Reconectando…"}
          </span>
        }
      />

      <div className="mb-3 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex gap-1 rounded-lg bg-muted p-1 md:w-80">
          {CANALES.map((c) => (
            <button
              key={c.label}
              onClick={() => navigate({ search: (s) => ({ ...s, canal: c.valor }), replace: true })}
              className={cn("flex-1 rounded-md px-2 py-1 text-sm font-semibold", canal === c.valor ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="relative md:max-w-sm md:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar nombre, teléfono o texto" className="pl-9" />
        </div>
        <label className="flex items-center justify-between gap-3 text-sm text-muted-foreground md:ml-auto">
          Solo no leídos
          <Switch checked={!!noLeidos} onCheckedChange={(v) => navigate({ search: (s) => ({ ...s, noLeidos: v || undefined }), replace: true })} />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          Solo con bot en pausa
          <Switch checked={!!pausado} onCheckedChange={(v) => navigate({ search: (s) => ({ ...s, pausado: v || undefined }), replace: true })} />
        </label>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className={cn("hidden border-b bg-muted/40 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground", COLUMNAS)}>
          <span>Contacto</span>
          <span>Canal</span>
          <span>Estado</span>
          <span className="text-right">Mensajes</span>
          <span className="text-right">Última actividad</span>
          <span />
        </div>
        {lista.error && (
          <div className="p-3">
            <ErrorState error={lista.error} />
          </div>
        )}
        {lista.isLoading && <p className="p-4 text-sm text-muted-foreground">Cargando…</p>}
        {lista.data?.length === 0 && (
          <p className="p-8 text-center text-sm text-muted-foreground">No hay conversaciones.</p>
        )}
        {lista.data?.map((c) => (
          <Fila key={c.unique_id} c={c} ahora={ahora} esAdmin={esAdmin} onBorrar={() => borrar(c)} />
        ))}
      </div>
    </>
  );
}

function Fila({ c, ahora, esAdmin, onBorrar }: { c: ConversacionFila; ahora: number; esAdmin: boolean; onBorrar: () => Promise<void> }) {
  const titulo = tituloConversacion(c);
  const wa = nombreWhatsApp(c);
  const ventana = c.canal === "whatsapp" ? ventanaWhatsApp(c.ultimo_cliente_at, ahora) : null;
  const sinLeer = c.no_leidos > 0;
  return (
    <div
      className={cn(
        "group relative flex gap-2 border-b px-4 py-3 last:border-b-0 hover:bg-muted/50",
        sinLeer && "bg-brand-accent/5",
        // Necesita soporte humano: borde rojo llamativo (va hasta arriba, lo ordena el API).
        c.soporte && "z-[1] rounded-md bg-red-50 shadow-[inset_0_0_0_3px_#dc2626] hover:bg-red-100/70",
        COLUMNAS,
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {sinLeer && <span className="h-2.5 w-2.5 flex-none rounded-full bg-brand-accent" aria-hidden />}
            {/* El enlace cubre toda la fila (after:inset-0); el botón de borrar queda encima. */}
            <Link
              to="/conversaciones/$id"
              params={{ id: c.unique_id }}
              className={cn(
                "truncate text-brand-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
                sinLeer ? "font-extrabold" : "font-semibold",
              )}
            >
              {titulo}
            </Link>
            {c.soporte && <SoporteTag />}
            {wa && <span className="hidden truncate text-xs text-muted-foreground sm:inline" title="Nombre en WhatsApp">WhatsApp: {wa}</span>}
            {sinLeer && (
              <span className="flex-none rounded-full bg-brand-accent px-1.5 text-xs font-bold leading-5 text-white tabular-nums" title="Mensajes sin leer">
                {c.no_leidos} sin leer
              </span>
            )}
          </div>
          <span className="shrink-0 text-xs text-muted-foreground md:hidden">{formatRelative(c.updated_at)}</span>
        </div>
        <p className={cn("mt-0.5 line-clamp-1 text-sm", sinLeer ? "font-medium text-foreground" : "text-muted-foreground")}>
          {c.ultimo_role === "assistant" ? "↪ " : ""}
          {sinMarcas(c.ultimo_texto) || "—"}
        </p>
        {(c.agendo || c.orden_medica) && (
          <div className="mt-1.5 hidden flex-wrap items-center gap-1.5 md:flex">
            <EtiquetasPills c={c} />
          </div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 md:hidden">
          <Pill>{c.canal === "whatsapp" ? "WhatsApp" : "Livechat"}</Pill>
          <EtiquetasPills c={c} />
          {c.bot_pausado && <Pill tono="warning">Bot en pausa</Pill>}
          <VentanaPill ventana={ventana} />
          <span className="text-xs text-muted-foreground">{c.preguntas} mensajes</span>
        </div>
      </div>
      <span className="hidden md:block">
        <Pill>{c.canal === "whatsapp" ? "WhatsApp" : "Livechat"}</Pill>
      </span>
      <span className="hidden md:flex md:flex-col md:items-start md:gap-1">
        {c.bot_pausado ? <Pill tono="warning">Bot en pausa</Pill> : <span className="text-sm text-muted-foreground">Bot activo</span>}
        <VentanaPill ventana={ventana} />
      </span>
      <span className="hidden text-right text-sm tabular-nums text-muted-foreground md:block">{c.preguntas}</span>
      <span className="hidden text-right text-sm text-muted-foreground md:block" title={formatDateTime(c.updated_at)}>
        {formatRelative(c.updated_at)}
      </span>
      <div className="relative z-10 flex justify-end">
        {esAdmin && (
          <div className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <BorrarConConfirmacion
              etiqueta="Eliminar conversación"
              titulo="¿Eliminar esta conversación?"
              descripcion={
                <>
                  <p>
                    Se borran la conversación de <b>{titulo}</b> y todos sus mensajes. No se puede deshacer.
                  </p>
                  <p>Las citas y cotizaciones que salieron de ella se conservan.</p>
                </>
              }
              onConfirmar={onBorrar}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function SoporteTag() {
  return (
    <span className="flex-none rounded-full bg-red-600 px-2 text-xs font-bold uppercase leading-5 tracking-wide text-white" title="El asistente pidió un asesor">
      Necesita soporte humano
    </span>
  );
}
