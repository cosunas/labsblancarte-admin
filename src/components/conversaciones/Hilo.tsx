import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, Loader2, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { conversacionesApi, type Control, type ConversacionDetalle, type Mensaje } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { cn, formatDateTime, formatRelative, formatTime } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BorrarConConfirmacion, Pill } from "@/components/ui-kit";

const MAX = 2000;

/** Hilo de una conversación con control del bot y caja para responder como asesor. */
export function Hilo({ id, onCerrar, onBorrar }: { id: string; onCerrar: () => void; onBorrar?: () => Promise<void> }) {
  const qc = useQueryClient();
  const clave = ["conversacion", id];
  const actualizar = (fn: (d: ConversacionDetalle) => ConversacionDetalle) =>
    qc.setQueryData<ConversacionDetalle>(clave, (d) => (d ? fn(d) : d));
  const agregarMensaje = (m: Mensaje) => actualizar((d) => (d.mensajes.some((x) => x.id === m.id) ? d : { ...d, mensajes: [...d.mensajes, m] }));
  const ponerControl = (c: Control) => actualizar((d) => ({ ...d, control: c }));

  const enVivo = usePanelEventos(
    id,
    (e) => {
      if (e.evento === "mensaje") agregarMensaje((e.datos as { mensaje: Mensaje }).mensaje);
      else if (e.evento === "control") ponerControl(e.datos as Control);
    },
    () => void qc.invalidateQueries({ queryKey: clave }),
  );
  // Sin socket, se consulta cada 15 s.
  const { data, isLoading } = useQuery({
    queryKey: clave,
    queryFn: () => conversacionesApi.detalle(id),
    refetchInterval: enVivo ? false : 15_000,
  });

  const bot = useMutation({
    mutationFn: (pausar: boolean) => conversacionesApi.bot(id, pausar),
    onSuccess: (c) => {
      ponerControl(c);
      qc.invalidateQueries({ queryKey: ["conversaciones"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [data?.mensajes.length, id]);

  if (isLoading || !data) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const { conversacion: c, control, mensajes } = data;
  const titulo = c.nombre || `Visitante ${c.visitor_id.slice(0, 8)}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-start gap-2">
          <button onClick={onCerrar} className="mt-0.5 rounded-md p-1 text-muted-foreground hover:bg-muted md:hidden" aria-label="Volver a la lista">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-xl font-bold text-brand-ink">{titulo}</h2>
            <Pill>{c.canal === "whatsapp" ? "WhatsApp" : "Livechat"}</Pill>
            <span className={cn("h-2 w-2 shrink-0 rounded-full", enVivo ? "bg-success" : "bg-muted-foreground")} title={enVivo ? "En vivo" : "Reconectando…"} />
          </div>
          <p className="text-xs text-muted-foreground">
            {c.telefono ? `${c.telefono} · ` : ""}
            {c.email ? `${c.email} · ` : ""}
            Inició {formatDateTime(c.created_at)} · idioma {c.idioma}
            {c.paciente_id && (
              <>
                {" · "}
                <Link to="/pacientes" search={{ id: c.paciente_id }} className="text-primary underline-offset-2 hover:underline">
                  ver paciente
                </Link>
              </>
            )}
          </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Controles control={control} cargando={bot.isPending} onCambiar={(pausar) => bot.mutate(pausar)} />
          {onBorrar && (
            <BorrarConConfirmacion
              etiqueta="Eliminar conversación"
              titulo="¿Eliminar esta conversación?"
              descripcion={
                <>
                  <p>
                    Se borran la conversación de <b>{titulo}</b> y sus {mensajes.length} mensajes. No se puede deshacer.
                  </p>
                  <p>Las citas y cotizaciones que salieron de ella se conservan.</p>
                </>
              }
              onConfirmar={onBorrar}
            />
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4">
        {mensajes.length === 0 && <p className="text-center text-sm text-muted-foreground">Sin mensajes.</p>}
        {mensajes.map((m) => (
          <Burbuja key={m.id} m={m} />
        ))}
        <div ref={fin} />
      </div>

      <Composer id={id} pausado={control.bot_pausado} onEnviado={(m, ctl) => {
        agregarMensaje(m);
        ponerControl(ctl);
        qc.invalidateQueries({ queryKey: ["conversaciones"] });
      }} />
    </div>
  );
}

function Controles({ control, cargando, onCambiar }: { control: Control; cargando: boolean; onCambiar: (pausar: boolean) => void }) {
  const activo = !control.bot_pausado;
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2">
      <div className="text-right">
        <p className={cn("text-sm font-medium", activo ? "text-foreground" : "text-warning-foreground")}>
          {activo ? "Bot activo" : "Bot en pausa: responde un asesor"}
        </p>
        <p className="text-xs text-muted-foreground">
          {!activo && control.pausado_hasta && `Se reactiva ${formatDateTime(control.pausado_hasta)}`}
          {control.pausado_por && ` ${activo ? "Reactivado" : "Pausado"} por ${control.pausado_por}${control.pausado_en ? ` ${formatRelative(control.pausado_en)}` : ""}`}
        </p>
      </div>
      <Switch checked={activo} disabled={cargando} onCheckedChange={(v) => onCambiar(!v)} aria-label="Bot activo" />
    </div>
  );
}

function Burbuja({ m }: { m: Mensaje }) {
  const cliente = m.de === "cliente";
  return (
    <div className={cn("flex", cliente ? "justify-start" : "justify-end")}>
      <div className={cn("max-w-[75%]", !cliente && "text-right")}>
        <p className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground" style={{ justifyContent: cliente ? "flex-start" : "flex-end" }}>
          {m.de === "cliente" && <UserRound className="h-3 w-3" />}
          {m.de === "bot" && <Bot className="h-3 w-3" />}
          {m.de === "cliente" ? "Cliente" : m.de === "bot" ? "Asistente" : `Asesor · ${m.autor_nombre}`}
          {m.tipo === "pausado" && " · bot en pausa"}
          <span>· {formatTime(m.created_at)}</span>
        </p>
        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-left shadow-sm",
            m.de === "cliente" && "rounded-tl-sm border bg-card",
            m.de === "bot" && "rounded-tr-sm bg-primary text-primary-foreground",
            m.de === "asesor" && "rounded-tr-sm bg-brand text-brand-foreground",
          )}
        >
          {(m.texto ?? "").replace(/\[\[[^\]]*\]\]/g, "").trim()}
        </div>
        {m.pagina && cliente && <p className="mt-0.5 text-xs text-muted-foreground">desde {m.pagina}</p>}
      </div>
    </div>
  );
}

function Composer({ id, pausado, onEnviado }: { id: string; pausado: boolean; onEnviado: (m: Mensaje, c: Control) => void }) {
  const [texto, setTexto] = useState("");
  const enviar = useMutation({
    mutationFn: (t: string) => conversacionesApi.enviar(id, t),
    onSuccess: (r) => {
      setTexto("");
      onEnviado(r.mensaje, r.control);
    },
    onError: (err) => toast.error(errorDe(err, "No se pudo enviar")),
  });
  const mandar = () => {
    const t = texto.trim();
    if (t && !enviar.isPending) enviar.mutate(t);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      mandar();
    }
  };
  return (
    <div className="border-t px-4 py-3">
      <div className="flex items-end gap-2">
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, MAX))}
          onKeyDown={onKeyDown}
          rows={2}
          placeholder="Escribe una respuesta como asesor…"
          className="min-h-[2.75rem] resize-none"
        />
        <Button onClick={mandar} disabled={!texto.trim() || enviar.isPending} aria-label="Enviar">
          {enviar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </div>
      <p className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>{pausado ? "El bot está en pausa: el cliente solo recibe tus mensajes." : "Al enviar se pausa el bot."} Enter envía, Shift+Enter nueva línea.</span>
        <span>
          {texto.length}/{MAX}
        </span>
      </p>
    </div>
  );
}
