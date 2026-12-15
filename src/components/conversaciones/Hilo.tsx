import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, ClipboardList, Clock, LifeBuoy, Loader2, Send, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import {
  conversacionesApi,
  type Control,
  type ConversacionDetalle,
  type Mensaje,
} from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { ponerAbierta } from "@/lib/aviso";
import { quitarNoLeidos } from "@/hooks/useNoLeidos";
import { cn, formatDateTime, formatRelative, formatTime } from "@/lib/utils";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BorrarConConfirmacion, Pill } from "@/components/ui-kit";
import {
  masReciente,
  POR_CERRAR_MS,
  sinMarcas,
  textoRestante,
  EtiquetasPills,
  nombreWhatsApp,
  tituloConversacion,
  useAhora,
  ventanaWhatsApp,
  type Ventana,
} from "./util";
import { AdjuntoChat, textoSinLeyendas } from "./Adjunto";

const MAX = 2000;

/**
 * Hilo de una conversación con control del bot y caja para responder como asesor.
 * soloLectura (usuario de sucursal): sin tiempo real, sin marcar leída, sin controles ni caja de respuesta.
 */
export function Hilo({
  id,
  onCerrar,
  onBorrar,
  soloLectura = false,
}: {
  id: string;
  onCerrar: () => void;
  onBorrar?: () => Promise<void>;
  soloLectura?: boolean;
}) {
  const qc = useQueryClient();
  const clave = ["conversacion", id];
  const actualizar = (fn: (d: ConversacionDetalle) => ConversacionDetalle) =>
    qc.setQueryData<ConversacionDetalle>(clave, (d) => (d ? fn(d) : d));
  const agregarMensaje = (m: Mensaje) =>
    actualizar((d) =>
      d.mensajes.some((x) => x.id === m.id)
        ? d
        : { ...d, mensajes: [...d.mensajes, m] },
    );
  const ponerControl = (c: Control) =>
    actualizar((d) => ({ ...d, control: c }));

  // Leída: al abrir, con cada mensaje del paciente mientras está a la vista y, si
  // llegó alguno con la pestaña en segundo plano, al volver a ella.
  const pendiente = useRef(false);
  const esperaLeida = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const marcarLeida = (demora = 0) => {
    clearTimeout(esperaLeida.current);
    esperaLeida.current = setTimeout(() => {
      pendiente.current = false;
      quitarNoLeidos(qc, id); // la pestaña y la insignia se limpian sin esperar al servidor
      conversacionesApi
        .marcarLeida(id)
        .then(() => {
          qc.invalidateQueries({ queryKey: ["no-leidas"] });
          qc.invalidateQueries({ queryKey: ["conversaciones"] });
        })
        .catch(() => {});
    }, demora);
  };
  useEffect(() => {
    if (soloLectura) return;
    ponerAbierta(id);
    marcarLeida();
    const alVolver = () => {
      if (document.visibilityState === "visible" && pendiente.current) marcarLeida();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      ponerAbierta(null);
      clearTimeout(esperaLeida.current);
      document.removeEventListener("visibilitychange", alVolver);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const enVivo = usePanelEventos(
    id,
    (e) => {
      if (e.evento === "mensaje") {
        const m = (e.datos as { mensaje: Mensaje }).mensaje;
        agregarMensaje(m);
        if (m.de === "cliente") {
          if (document.visibilityState === "visible") marcarLeida(1000);
          else pendiente.current = true;
        }
      } else if (e.evento === "control") ponerControl(e.datos as Control);
    },
    () => void qc.invalidateQueries({ queryKey: clave }),
    !soloLectura,
  );
  // Sin socket, se consulta cada 15 s (solo lectura: es historial, no se refresca).
  const { data, isLoading, error } = useQuery({
    queryKey: clave,
    queryFn: () => conversacionesApi.detalle(id),
    refetchInterval: soloLectura || enVivo ? false : 15_000,
    retry: soloLectura ? false : 3,
  });

  const bot = useMutation({
    mutationFn: (pausar: boolean) => conversacionesApi.bot(id, pausar),
    onSuccess: (c) => {
      ponerControl(c);
      qc.invalidateQueries({ queryKey: ["conversaciones"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  // Quita la marca "necesita soporte humano": sin borde rojo y deja de ir hasta arriba.
  const soporte = useMutation({
    mutationFn: () => conversacionesApi.quitarSoporte(id),
    onSuccess: (c) => {
      ponerControl(c);
      qc.invalidateQueries({ queryKey: ["conversaciones"] });
      toast.success("Soporte humano desactivado");
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  const fin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [data?.mensajes.length, id]);
  const ahora = useAhora();

  if (error && !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
        <p>
          {soloLectura
            ? "La conversación ya no está disponible: se puede ver solo hasta 1 hora después de la cita."
            : errorDe(error, "No se pudo cargar la conversación")}
        </p>
        <Button variant="outline" size="sm" onClick={onCerrar}>
          Volver
        </Button>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const { conversacion: c, control, mensajes } = data;
  const titulo = tituloConversacion(c);
  const wa = nombreWhatsApp(c);
  // WhatsApp: la ventana de 24 h corre desde el último mensaje del cliente. Se toma también el
  // último que llegó por el socket, para que se reabra o extienda sin recargar.
  const ventana =
    c.canal === "whatsapp"
      ? ventanaWhatsApp(
          masReciente(
            c.ultimo_cliente_at,
            ...mensajes
              .filter((m) => m.de === "cliente")
              .map((m) => m.created_at),
          ),
          ahora,
        )
      : null;
  const ventanaCerrada =
    c.canal === "whatsapp" && (!ventana || !ventana.abierta);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2">
        <div className="flex min-w-0 items-start gap-2">
          <button
            onClick={onCerrar}
            className="mt-0.5 flex items-center gap-1 rounded-md px-1.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Volver a la lista"
            title="Volver a la lista (Esc)"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{soloLectura ? "Volver" : "Conversaciones"}</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-xl font-bold text-brand-ink">
                {titulo}
              </h2>
              <Pill>{c.canal === "whatsapp" ? "WhatsApp" : "Livechat"}</Pill>
              <EtiquetasPills c={c} />
              {soloLectura ? (
                <Pill>Solo lectura</Pill>
              ) : (
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    enVivo ? "bg-success" : "bg-muted-foreground",
                  )}
                  title={enVivo ? "En vivo" : "Reconectando…"}
                />
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {wa ? `WhatsApp: ${wa} · ` : ""}
              {c.telefono ? `${c.telefono} · ` : ""}
              {c.email ? `${c.email} · ` : ""}
              Inició {formatDateTime(c.created_at)} · idioma {c.idioma}
              {c.paciente_id && (
                <>
                  {" · "}
                  <Link
                    to="/pacientes"
                    search={{ id: c.paciente_id }}
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    ver paciente
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        {!soloLectura && <div className="flex items-center gap-2">
          <Controles
            control={control}
            cargando={bot.isPending}
            onCambiar={(pausar) => bot.mutate(pausar)}
          />
          {onBorrar && (
            <BorrarConConfirmacion
              etiqueta="Eliminar conversación"
              titulo="¿Eliminar esta conversación?"
              descripcion={
                <>
                  <p>
                    Se borran la conversación de <b>{titulo}</b> y sus{" "}
                    {mensajes.length} mensajes. No se puede deshacer.
                  </p>
                  <p>
                    Las citas y cotizaciones que salieron de ella se conservan.
                  </p>
                </>
              }
              onConfirmar={onBorrar}
            />
          )}
        </div>}
      </div>

      {!soloLectura && control.soporte && (
        <BarraSoporte
          desde={control.soporte_desde}
          pendientes={pendientesDesde(mensajes, control.soporte_desde)}
          cargando={soporte.isPending}
          onQuitar={() => soporte.mutate()}
        />
      )}

      {!soloLectura && c.canal === "whatsapp" && (
        <BarraVentana ventana={ventana} ahora={ahora} />
      )}

      <div className="min-h-0 flex-1 overflow-y-auto bg-background px-3 py-3 sm:px-6">
        <div className="w-full space-y-2">
          {mensajes.length === 0 && (
            <p className="text-center text-sm text-muted-foreground">
              Sin mensajes.
            </p>
          )}
          {mensajes.map((m) => (
            <Burbuja key={m.id} m={m} />
          ))}
          <div ref={fin} />
        </div>
      </div>

      {!soloLectura && <Composer
        id={id}
        pausado={control.bot_pausado}
        ventanaCerrada={ventanaCerrada}
        onEnviado={(m, ctl) => {
          agregarMensaje(m);
          ponerControl(ctl);
          qc.invalidateQueries({ queryKey: ["conversaciones"] });
        }}
      />}
    </div>
  );
}

const HOY_FMT = new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Tijuana",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "hoy 15:42", "mañana 09:10" o "08/12/2026 15:42" (hora de Mexicali). */
function cuando(d: Date, ahora: number): string {
  const dia = HOY_FMT.format(d);
  if (dia === HOY_FMT.format(ahora)) return `hoy ${formatTime(d)}`;
  if (dia === HOY_FMT.format(ahora + 86_400_000))
    return `mañana ${formatTime(d)}`;
  if (dia === HOY_FMT.format(ahora - 86_400_000))
    return `ayer ${formatTime(d)}`;
  return formatDateTime(d);
}

/** Aviso de la ventana de 24 h de WhatsApp para mensajes libres. */
function BarraVentana({
  ventana,
  ahora,
}: {
  ventana: Ventana | null;
  ahora: number;
}) {
  const abierta = !!ventana?.abierta;
  const porCerrar = abierta && ventana!.restanteMs < POR_CERRAR_MS;
  return (
    <div
      className={cn(
        "flex items-center gap-2 border-b px-4 py-2 text-sm",
        !abierta && "bg-muted text-muted-foreground",
        abierta && !porCerrar && "bg-success-soft text-success",
        porCerrar && "bg-warning-soft text-warning-foreground",
      )}
    >
      <Clock className="h-4 w-4 shrink-0" />
      {!ventana ? (
        <span>
          El cliente aún no ha escrito: WhatsApp no deja mandar mensajes libres
          hasta que lo haga.
        </span>
      ) : abierta ? (
        <span>
          <b>Ventana de WhatsApp abierta</b> · cierra{" "}
          {cuando(ventana.cierra, ahora)} (quedan{" "}
          {textoRestante(ventana.restanteMs)}). Después solo se puede responder
          si el cliente vuelve a escribir.
        </span>
      ) : (
        <span>
          <b>La ventana de 24 h cerró {cuando(ventana.cierra, ahora)}.</b>{" "}
          WhatsApp no deja mandar mensajes libres hasta que el cliente vuelva a
          escribir.
        </span>
      )}
    </div>
  );
}

/** El asistente pidió un asesor: aviso rojo con el botón para apagar el soporte humano. */
function BarraSoporte({
  desde,
  pendientes,
  cargando,
  onQuitar,
}: {
  desde: string | null;
  pendientes: string[];
  cargando: boolean;
  onQuitar: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b-2 border-red-600 bg-red-50 px-4 py-2.5 text-sm text-red-800">
      <LifeBuoy className="h-4 w-4 shrink-0 self-start text-red-600 mt-0.5" />
      <div className="min-w-0 flex-1">
        <p>
          <b>Necesita soporte humano.</b> El asistente pidió un asesor
          {desde ? ` ${formatRelative(desde)}` : ""}; el bot sigue contestando.
          Cuando la atiendas, apaga la marca para que deje de ir hasta arriba.
        </p>
        {pendientes.length > 0 && (
          <div className="mt-1.5">
            <p className="font-semibold">Pendientes por resolverle al paciente:</p>
            <ul className="mt-0.5 list-disc space-y-0.5 pl-5">
              {pendientes.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <Button
        size="sm"
        onClick={onQuitar}
        disabled={cargando}
        className="bg-red-600 text-white hover:bg-red-700"
      >
        {cargando && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
        Quitar soporte humano
      </Button>
    </div>
  );
}

function Controles({
  control,
  cargando,
  onCambiar,
}: {
  control: Control;
  cargando: boolean;
  onCambiar: (pausar: boolean) => void;
}) {
  const activo = !control.bot_pausado;
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2">
      <div className="text-right">
        <p
          className={cn(
            "text-sm font-medium",
            activo ? "text-foreground" : "text-warning-foreground",
          )}
        >
          {activo ? "Bot activo" : "Bot en pausa: responde un asesor"}
        </p>
        <p className="text-xs text-muted-foreground">
          {!activo &&
            control.pausado_hasta &&
            `Se reactiva ${formatDateTime(control.pausado_hasta)}`}
          {control.pausado_por &&
            ` ${activo ? "Reactivado" : "Pausado"} por ${control.pausado_por}${control.pausado_en ? ` ${formatRelative(control.pausado_en)}` : ""}`}
        </p>
      </div>
      <Switch
        checked={activo}
        disabled={cargando}
        onCheckedChange={(v) => onCambiar(!v)}
        aria-label="Bot activo"
      />
    </div>
  );
}

/** Renglones de una nota de pendientes ("• a\n• b" → ["a", "b"]). */
const renglonesNota = (t: string | null) =>
  (t ?? "")
    .split("\n")
    .map((l) => l.replace(/^\s*[•\-*]\s*/, "").trim())
    .filter(Boolean);

/** Pendientes de las notas desde que se marcó el soporte actual (sin repetir). */
function pendientesDesde(mensajes: Mensaje[], desde: string | null): string[] {
  const inicio = desde ? new Date(desde).getTime() - 1000 : 0;
  const vistos = new Set<string>();
  return mensajes
    .filter((m) => m.de === "nota" && new Date(m.created_at).getTime() >= inicio)
    .flatMap((m) => renglonesNota(m.texto))
    .filter((p) => (vistos.has(p.toLowerCase()) ? false : (vistos.add(p.toLowerCase()), true)));
}

/** Nota interna del asistente para el equipo: el paciente no la ve. */
function NotaPendientes({ m }: { m: Mensaje }) {
  return (
    <div className="flex justify-center py-1">
      <div className="w-full max-w-[85%] rounded-lg border border-dashed border-red-400 bg-red-50/70 px-3.5 py-2 text-sm text-red-900">
        <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-red-700">
          <ClipboardList className="h-3.5 w-3.5" />
          Nota para el equipo · pendientes
          <span className="font-normal normal-case tracking-normal text-red-600/80">
            · {formatTime(m.created_at)} · el paciente no la ve
          </span>
        </p>
        <ul className="list-disc space-y-0.5 pl-5">
          {renglonesNota(m.texto).map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Burbuja({ m }: { m: Mensaje }) {
  if (m.de === "nota") return <NotaPendientes m={m} />;
  const cliente = m.de === "cliente";
  const adjuntos = m.adjuntos ?? [];
  const texto = textoSinLeyendas(sinMarcas(m.texto), adjuntos);
  return (
    <div className={cn("flex", cliente ? "justify-start" : "justify-end")}>
      <div className={cn("max-w-[80%]", !cliente && "text-right")}>
        <p
          className="mb-0.5 flex items-center gap-1 text-xs text-muted-foreground"
          style={{ justifyContent: cliente ? "flex-start" : "flex-end" }}
        >
          {m.de === "cliente" && <UserRound className="h-3 w-3" />}
          {m.de === "bot" && <Bot className="h-3 w-3" />}
          {m.de === "cliente"
            ? "Cliente"
            : m.de === "bot"
              ? "Asistente"
              : `Asesor · ${m.autor_nombre}`}
          {m.tipo === "pausado" && " · bot en pausa"}
          <span>· {formatTime(m.created_at)}</span>
        </p>
        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-2xl px-3.5 py-1.5 text-left shadow-sm",
            m.de === "cliente" && "rounded-tl-sm border bg-card",
            m.de === "bot" &&
              "rounded-tr-sm bg-primary text-primary-foreground",
            m.de === "asesor" && "rounded-tr-sm bg-brand text-brand-foreground",
          )}
        >
          {texto}
          {adjuntos.length > 0 && (
            <div className={cn("space-y-2", texto && "mt-2")}>
              {adjuntos.map((a) => (
                <AdjuntoChat key={`${a.tipo}:${a.id}`} a={a} enBurbujaOscura={!cliente} />
              ))}
            </div>
          )}
        </div>
        {m.pagina && cliente && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            desde {m.pagina}
          </p>
        )}
      </div>
    </div>
  );
}

function Composer({
  id,
  pausado,
  ventanaCerrada,
  onEnviado,
}: {
  id: string;
  pausado: boolean;
  ventanaCerrada: boolean;
  onEnviado: (m: Mensaje, c: Control) => void;
}) {
  const [texto, setTexto] = useState("");
  const enviar = useMutation({
    mutationFn: (t: string) => conversacionesApi.enviar(id, t),
    onSuccess: (r) => {
      setTexto("");
      onEnviado(r.mensaje, r.control);
      // WhatsApp: el mensaje queda guardado en el panel aunque Bird no lo haya mandado.
      if (r.whatsapp?.enviado === false)
        toast.error(
          `No salió por WhatsApp: ${r.whatsapp.error ?? "error de Bird"}. Quedó guardado solo en el panel.`,
        );
      if (r.whatsapp?.errorNota)
        toast.warning(
          `No se actualizó la asignación en Bird: ${r.whatsapp.errorNota}`,
        );
    },
    onError: (err) => toast.error(errorDe(err, "No se pudo enviar")),
  });
  const mandar = () => {
    const t = texto.trim();
    if (t && !enviar.isPending && !ventanaCerrada) enviar.mutate(t);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      mandar();
    }
  };
  return (
    <div className="border-t px-3 py-2 sm:px-6">
      <div className="w-full">
        <div className="flex items-end gap-2">
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value.slice(0, MAX))}
            onKeyDown={onKeyDown}
            rows={2}
            disabled={ventanaCerrada}
            placeholder={
              ventanaCerrada
                ? "Ventana de 24 h cerrada: espera a que el cliente vuelva a escribir."
                : "Escribe una respuesta como asesor…"
            }
            className="min-h-[2.75rem] resize-none"
          />
          <Button
            onClick={mandar}
            disabled={!texto.trim() || enviar.isPending || ventanaCerrada}
            aria-label="Enviar"
          >
            {enviar.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>
            {pausado
              ? "El bot está en pausa: el cliente solo recibe tus mensajes."
              : "Al enviar se pausa el bot."}{" "}
            Enter envía, Shift+Enter nueva línea.
          </span>
          <span>
            {texto.length}/{MAX}
          </span>
        </p>
      </div>
    </div>
  );
}
