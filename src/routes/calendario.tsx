import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";
import type { EventDropArg, EventInput } from "@fullcalendar/core";
import { toast } from "sonner";
import {
  ESTADOS_CITA,
  ESTADOS_DEVELLAB,
  ESTADOS_PAGO,
  catalogoApi,
  citasApi,
  configuracionApi,
  money,
  ordenesApi,
  sucursalesApi,
  type Cita,
  type CitaCambios,
  type EstadoCita,
  type Sucursal,
} from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui-kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/calendario")({ component: Calendario });

const TODAS = "todas";
const sumarMin = (hora: string, min: number) => {
  const [h, m] = hora.split(":").map(Number);
  const t = h * 60 + m + min;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
/** Hoy en Mexicali (las citas y el envío a Devellab usan esa zona). */
const hoyMexicali = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tijuana" }).format(new Date());
const sumarDias = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const aMin = (hora: string) => {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
};
const marcaDevellab = (c: Cita) =>
  c.devellab_estado === "enviada" ? " ✓" : c.devellab_estado === "error" || c.devellab_estado === "vencida" || c.devellab_estado === "revisar" ? " ⚠" : "";

type Vista = "calendario" | "sucursal";
const guardado = <T extends string>(clave: string, def: T): T => {
  try {
    return (localStorage.getItem(clave) as T | null) ?? def;
  } catch {
    return def;
  }
};

function Calendario() {
  const qc = useQueryClient();
  const [rango, setRango] = useState<{ desde: string; hasta: string } | null>(null);
  const [vista, setVista] = useState<Vista>(() => guardado<Vista>("calendario.vista", "calendario"));
  const [sucursal, setSucursal] = useState<string>(() => guardado<string>("calendario.sucursal", TODAS));
  const [dia, setDia] = useState(hoyMexicali);
  const [verCanceladas, setVerCanceladas] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [verEnvio, setVerEnvio] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("calendario.vista", vista);
      localStorage.setItem("calendario.sucursal", sucursal);
    } catch {
      /* sin localStorage */
    }
  }, [vista, sucursal]);

  const { data: sucursales = [] } = useQuery({ queryKey: ["sucursales"], queryFn: sucursalesApi.lista });
  // Si la sucursal guardada ya no existe, volver a "todas".
  useEffect(() => {
    if (sucursal !== TODAS && sucursales.length && !sucursales.some((s) => s.id === sucursal)) setSucursal(TODAS);
  }, [sucursales, sucursal]);
  const periodo = vista === "sucursal" ? { desde: dia, hasta: dia } : rango;
  const filtros = { ...periodo, sucursal: sucursal === TODAS ? undefined : sucursal };
  const { data: citas = [] } = useQuery({
    queryKey: ["citas", filtros],
    queryFn: () => citasApi.lista(filtros),
    enabled: !!periodo,
    refetchInterval: 60_000,
  });
  const visibles = useMemo(() => citas.filter((c) => verCanceladas || c.estado !== "cancelada"), [citas, verCanceladas]);

  // Horas visibles: de 07:00 (o la primera cita) a 12:00 (o el fin de la última), para que quepa sin scroll.
  const horas = useMemo(() => {
    let ini = 7 * 60;
    let fin = 12 * 60;
    for (const c of visibles) {
      const t = aMin(c.hora);
      ini = Math.min(ini, Math.floor(t / 60) * 60);
      fin = Math.max(fin, Math.ceil((t + (c.slot_min || 15)) / 60) * 60);
    }
    const f = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:00:00`;
    return { min: f(ini), max: f(Math.min(fin, 24 * 60)) };
  }, [visibles]);

  const eventos: EventInput[] = useMemo(
    () =>
      visibles.map((c) => ({
          id: c.folio,
          title: `${c.nombre}${sucursal === TODAS ? ` · ${c.sucursal}` : ""}${marcaDevellab(c)}`,
          start: `${c.fecha}T${c.hora}`,
          end: `${c.fecha}T${sumarMin(c.hora, c.slot_min || 15)}`,
          backgroundColor: ESTADOS_CITA[c.estado].color,
          borderColor: ESTADOS_CITA[c.estado].color,
          editable: c.estado === "pendiente" || c.estado === "confirmada",
        })),
    [visibles, sucursal],
  );

  const mover = useMutation({
    mutationFn: ({ folio, fecha, hora }: { folio: string; fecha: string; hora: string }) => citasApi.actualizar(folio, { fecha, hora }),
    onSuccess: (r) => {
      toast.success("Cita reagendada");
      if (r.aviso) toast.warning(r.aviso, { duration: 10_000 });
      qc.invalidateQueries({ queryKey: ["citas"] });
    },
  });

  const onDrop = (info: EventDropArg) => {
    const d = info.event.start!;
    const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hora = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    mover.mutate(
      { folio: info.event.id, fecha, hora },
      {
        onError: (err) => {
          info.revert();
          toast.error(errorDe(err, "No se pudo reagendar"));
        },
      },
    );
  };

  const cita = citas.find((c) => c.folio === abierta) ?? null;

  return (
    <>
      <PageHeader
        eyebrow="Agenda"
        title="Calendario"
        description="Citas agendadas desde el sitio y el chat. Arrastra una cita para reagendarla. Las confirmadas se envían a Devellab el día de la cita."
        actions={
          <>
            <div className="inline-flex rounded-lg border p-0.5">
              {(
                [
                  ["calendario", "Calendario"],
                  ["sucursal", "Por sucursal"],
                ] as const
              ).map(([v, label]) => (
                <Button key={v} size="sm" variant={vista === v ? "default" : "ghost"} onClick={() => setVista(v)}>
                  {label}
                </Button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={verCanceladas} onChange={(e) => setVerCanceladas(e.target.checked)} />
              Ver canceladas
            </label>
            <Button variant="outline" onClick={() => setVerEnvio(true)}>
              Envío a Devellab
            </Button>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[{ id: TODAS, nombre: "Todas" }, ...sucursales].map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSucursal(s.id)}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              sucursal === s.id ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"
            }`}
          >
            {s.nombre}
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
        {Object.entries(ESTADOS_CITA).map(([k, v]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.color }} />
            {v.label}
          </span>
        ))}
        <span>✓ en Devellab · ⚠ no se pudo enviar</span>
      </div>
      {vista === "calendario" ? (
        <div className="h-[calc(100dvh-20rem)] min-h-[28rem] lg:h-[calc(100dvh-17.5rem)]">
          <div className="h-full rounded-xl border bg-card p-3 shadow-sm">
            <FullCalendar
              plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]}
              locale={esLocale}
              initialView="timeGridWeek"
              headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" }}
              height="100%"
              expandRows
              slotMinTime={horas.min}
              slotMaxTime={horas.max}
              slotDuration="00:15:00"
              slotLabelInterval="01:00"
              allDaySlot={false}
              nowIndicator
              events={eventos}
              eventDurationEditable={false}
              eventDrop={onDrop}
              eventClick={(i) => setAbierta(i.event.id)}
              datesSet={(r) => {
                const desde = r.startStr.slice(0, 10);
                const fin = new Date(r.end.getTime() - 86_400_000);
                const hasta = `${fin.getFullYear()}-${String(fin.getMonth() + 1).padStart(2, "0")}-${String(fin.getDate()).padStart(2, "0")}`;
                setRango((p) => (p?.desde === desde && p.hasta === hasta ? p : { desde, hasta }));
              }}
            />
          </div>
        </div>
      ) : (
        <PorSucursal
          dia={dia}
          setDia={setDia}
          citas={visibles}
          sucursales={sucursal === TODAS ? sucursales : sucursales.filter((s) => s.id === sucursal)}
          onAbrir={setAbierta}
        />
      )}
      <Sheet open={!!cita} onOpenChange={(o) => !o && setAbierta(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">{cita && <DetalleCita key={cita.folio} cita={cita} />}</SheetContent>
      </Sheet>
      <Dialog open={verEnvio} onOpenChange={setVerEnvio}>
        <DialogContent className="sm:max-w-lg">{verEnvio && <ConfigEnvio />}</DialogContent>
      </Dialog>
    </>
  );
}

/** Un día, una columna por sucursal con sus citas en orden de hora. */
function PorSucursal({
  dia,
  setDia,
  citas,
  sucursales,
  onAbrir,
}: {
  dia: string;
  setDia: (d: string) => void;
  citas: Cita[];
  sucursales: Sucursal[];
  onAbrir: (folio: string) => void;
}) {
  const hoy = hoyMexicali();
  const porSucursal = new Map<string, Cita[]>();
  for (const c of citas) porSucursal.set(c.sucursal_id, [...(porSucursal.get(c.sucursal_id) ?? []), c]);
  // Inactivas solo si tienen citas ese día.
  const columnas = sucursales.filter((s) => s.activo || porSucursal.has(s.id));
  const titulo = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${dia}T12:00:00`));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setDia(sumarDias(dia, -1))} aria-label="Día anterior">
          ‹
        </Button>
        <Button size="sm" variant="outline" onClick={() => setDia(sumarDias(dia, 1))} aria-label="Día siguiente">
          ›
        </Button>
        <Button size="sm" variant={dia === hoy ? "default" : "outline"} onClick={() => setDia(hoy)}>
          Hoy
        </Button>
        <Input type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} className="h-8 w-40" />
        <span className="font-medium capitalize">{titulo}</span>
        <span className="text-sm text-muted-foreground">· {citas.length} cita(s)</span>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${columnas.length === 1 ? "100%" : "15rem"}, 1fr))` }}>
        {columnas.map((s) => {
          const lista = (porSucursal.get(s.id) ?? []).slice().sort((a, b) => a.hora.localeCompare(b.hora));
          return (
            <div key={s.id} className="rounded-xl border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b px-3 py-2">
                <span className="font-medium">{s.nombre}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{lista.length}</span>
              </div>
              {lista.length ? (
                <ul className="divide-y">
                  {lista.map((c) => (
                    <li key={c.folio}>
                      <button
                        type="button"
                        onClick={() => onAbrir(c.folio)}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-muted ${c.estado === "cancelada" ? "opacity-50" : ""}`}
                      >
                        <span className="w-11 shrink-0 font-mono tabular-nums">{c.hora.slice(0, 5)}</span>
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ESTADOS_CITA[c.estado].color }} title={ESTADOS_CITA[c.estado].label} />
                        <span className={`min-w-0 flex-1 truncate ${c.estado === "cancelada" ? "line-through" : ""}`}>
                          {c.nombre}
                          {marcaDevellab(c)}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {c.estudios.length ? `${c.estudios.length} est.` : c.estudios_por_confirmar?.length ? "por confirmar" : "con orden"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-3 text-sm text-muted-foreground">Sin citas</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type DatosPaciente = { paciente_nombre: string; paciente_apellidos: string; paciente_sexo: "" | "M" | "F"; fecha_nacimiento: string };

// Orden médica que el paciente subió por el chat: la foto original junto a lo que se leyó y lo que confirmó,
// para revisarla en sucursal (una lectura puede omitir un estudio). La foto se borra a los 90 días.
function OrdenMedicaCita({ id }: { id: string }) {
  const { data: orden, isLoading } = useQuery({ queryKey: ["orden", id], queryFn: () => ordenesApi.detalle(id) });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!orden?.archivo_disponible) return;
    let vivo = true;
    let creada: string | null = null;
    ordenesApi
      .archivo(id)
      .then((b) => {
        if (!vivo) return;
        creada = URL.createObjectURL(b);
        setUrl(creada);
      })
      .catch(() => {});
    return () => {
      vivo = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [id, orden?.archivo_disponible]);

  if (isLoading || !orden) return null;
  const leidos = orden.coincidencias ?? [];
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="field-label">Orden médica (subida por chat)</p>
      {url ? (
        orden.mime === "application/pdf" ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            Abrir PDF de la orden
          </a>
        ) : (
          <a href={url} target="_blank" rel="noopener noreferrer" title="Abrir en grande">
            <img src={url} alt="Orden médica del paciente" className="max-h-72 w-full rounded border object-contain" />
          </a>
        )
      ) : (
        <p className="text-xs text-muted-foreground">{orden.archivo_disponible ? "Cargando foto…" : "La foto ya se borró (90 días)."}</p>
      )}
      <p className="text-xs text-muted-foreground">
        Revisa la foto contra la lista: la lectura automática puede omitir un estudio.
      </p>
      {leidos.length > 0 && (
        <div>
          <p className="text-xs font-medium">Lo que se leyó</p>
          <ul className="text-xs">
            {leidos.map((e, i) => (
              <li key={i}>
                {e.n}. {e.texto}
                {e.subopcion ? ` (${e.subopcion})` : ""} → {e.servicio?.nombre ?? e.nombre_sugerido ?? e.candidatos?.map((c) => c.nombre).join(" / ") ?? "—"}
                {e.confianza === "baja" ? " · lectura dudosa" : ""}
                {e.confianza === "media" ? " · no se lee bien: se le preguntó al paciente, no está en la lista" : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
      {orden.confirmado?.quitados?.length ? (
        <p className="text-xs">
          <span className="font-medium">El paciente quitó:</span> {orden.confirmado.quitados.join(", ")}
        </p>
      ) : null}
      {orden.extraccion?.indicaciones?.length ? (
        <p className="text-xs">
          <span className="font-medium">Indicaciones de la orden:</span> {orden.extraccion.indicaciones.join("; ")}
        </p>
      ) : null}
    </div>
  );
}

function DetalleCita({ cita }: { cita: Cita }) {
  const qc = useQueryClient();
  const [notas, setNotas] = useState(cita.notas ?? "");
  const inicial: DatosPaciente = {
    paciente_nombre: cita.paciente_nombre ?? cita.nombre ?? "",
    paciente_apellidos: cita.paciente_apellidos ?? "",
    paciente_sexo: cita.paciente_sexo ?? "",
    fecha_nacimiento: cita.fecha_nacimiento ?? "",
  };
  const [pac, setPac] = useState<DatosPaciente>(inicial);
  useEffect(() => setNotas(cita.notas ?? ""), [cita.notas]);

  const completo = !!(pac.paciente_nombre.trim() && pac.paciente_apellidos.trim() && pac.paciente_sexo && pac.fecha_nacimiento);
  const pacienteCambios = (): CitaCambios => ({
    paciente_nombre: pac.paciente_nombre.trim() || null,
    paciente_apellidos: pac.paciente_apellidos.trim() || null,
    paciente_sexo: pac.paciente_sexo || null,
    fecha_nacimiento: pac.fecha_nacimiento || null,
  });
  const pacienteCambio = JSON.stringify(pac) !== JSON.stringify(inicial);

  const guardar = useMutation({
    mutationFn: (d: CitaCambios) => citasApi.actualizar(cita.folio, d),
    onSuccess: (r) => {
      toast.success("Cita actualizada");
      if (r.aviso) toast.warning(r.aviso, { duration: 10_000 });
      qc.invalidateQueries({ queryKey: ["citas"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });
  const enviar = useMutation({
    mutationFn: () => citasApi.enviarDevellab(cita.folio),
    onSuccess: (r) => {
      if (r.ok) toast.success(`Enviada a Devellab${r.devellab_order_id ? ` (orden ${r.devellab_order_id})` : ""}`);
      else toast.error(r.devellab_error || "No se pudo enviar");
      qc.invalidateQueries({ queryKey: ["citas"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  const pagoDev = useMutation({
    mutationFn: (accion: "reintentar" | "aplicado" | "resuelto") => citasApi.pagoDevellab(cita.folio, accion),
    onSuccess: (r) => {
      toast.success(r.devellab_pago_estado === "pendiente" ? "Se aplicará el pago en la siguiente pasada" : "Listo");
      qc.invalidateQueries({ queryKey: ["citas"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  const cambiarEstado = (e: EstadoCita) => {
    // Reconfirmar manda también los datos del paciente (Devellab los exige).
    guardar.mutate(e === "confirmada" ? { estado: e, ...pacienteCambios() } : { estado: e });
  };

  const total = cita.estudios.reduce((s, e) => s + (e.precio ?? 0), 0);
  const dev = ESTADOS_DEVELLAB[cita.devellab_estado];
  const pago = ESTADOS_PAGO[cita.pago_estado ?? "sin_pago"];
  const esHoy = cita.fecha === hoyMexicali();
  const puedeEnviarYa = cita.estado === "confirmada" && esHoy && ["pendiente", "error", "enviando"].includes(cita.devellab_estado);

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {cita.nombre} <span className="font-normal text-muted-foreground">· {cita.folio}</span>
        </SheetTitle>
      </SheetHeader>
      <div className="space-y-5 px-4 pb-6 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <Dato label="Fecha">{formatDate(cita.fecha)} · {cita.hora}</Dato>
          <Dato label="Sucursal">{cita.sucursal}</Dato>
          <Dato label="Teléfono">{cita.telefono}</Dato>
          <Dato label="Correo">{cita.email || "—"}</Dato>
          <Dato label="Orden médica">{cita.orden_medica_id ? "Subida por chat" : cita.tiene_orden_medica ? "Sí" : "No"}</Dato>
          <Dato label="Canal">{cita.canal}</Dato>
          <Dato label="Agendada">{formatDateTime(cita.created_at)}</Dato>
        </div>
        <div>
          <p className="field-label">Estudios</p>
          {cita.estudios.length ? (
            <ul className="divide-y rounded-lg border">
              {cita.estudios.map((e) => (
                <li key={e.servicio_id} className="flex justify-between px-3 py-1.5">
                  <span>
                    {e.nombre}
                    {e.opcion ? ` (${e.opcion})` : ""}
                  </span>
                  <span className="text-muted-foreground">{money(e.precio)}</span>
                </li>
              ))}
              <li className="flex justify-between px-3 py-1.5 font-medium">
                <span>Total de referencia</span>
                <span>{money(total)}</span>
              </li>
            </ul>
          ) : (
            !cita.estudios_por_confirmar?.length && <p className="text-muted-foreground">Trae orden médica; los estudios se definen en sucursal.</p>
          )}
          {!!cita.estudios_por_confirmar?.length && <PorConfirmar cita={cita} />}
        </div>
        {cita.orden_medica_id && <OrdenMedicaCita id={cita.orden_medica_id} />}

        <div className="space-y-1.5 rounded-lg border p-3">
          <p className="field-label">Pago</p>
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${pago.clase}`}>{pago.label}</span>
          {cita.pago_monto_mxn != null && cita.pago_estado !== "sin_pago" && (
            <p>
              {money(Number(cita.pago_monto_mxn))}
              {cita.metodo_pago ? ` · ${cita.metodo_pago}` : ""}
            </p>
          )}
          {cita.pagado_at && <p className="text-xs text-muted-foreground">Pagada {formatDateTime(cita.pagado_at)}</p>}
          {cita.mp_payment_id && <p className="text-xs text-muted-foreground">Pago Mercado Pago {cita.mp_payment_id}{cita.mp_status_detail ? ` (${cita.mp_status_detail})` : ""}</p>}
          {cita.ticket_url && cita.pago_estado === "en_proceso" && (
            <a href={cita.ticket_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline">
              Ver ficha OXXO / SPEI
            </a>
          )}
          {cita.pago_estado === "pagado" && cita.estado === "cancelada" && (
            <p className="text-xs text-danger">Cita cancelada con pago en línea: reembolsa desde el panel de Mercado Pago.</p>
          )}
          {cita.pagador_email && (
            <div className="border-t pt-1.5 text-xs">
              <p className="text-muted-foreground">Pagó (titular de la tarjeta)</p>
              <p className="font-medium">
                {cita.pagador_nombre} {cita.pagador_apellidos}
              </p>
              <p>
                {cita.pagador_email} · {cita.pagador_telefono}
              </p>
              <p className="text-muted-foreground">
                {cita.pagador_calle} {cita.pagador_numero}, {cita.pagador_colonia}, CP {cita.pagador_cp}, {cita.pagador_ciudad}, {cita.pagador_estado}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-2 rounded-lg border p-3">
          <p className="field-label">Paciente</p>
          <p className="text-xs text-muted-foreground">
            Uno por teléfono: estos datos aplican a todas sus citas y con ellos se registra en Devellab el día de su primera cita.
            {cita.devellab_patient_id ? ` Ya está en Devellab (id ${cita.devellab_patient_id}); si los corriges aquí, corrígelos allá también.` : ""}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="pnombre">Nombre(s)</Label>
              <Input id="pnombre" value={pac.paciente_nombre} onChange={(e) => setPac({ ...pac, paciente_nombre: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="papellidos">Apellidos</Label>
              <Input id="papellidos" value={pac.paciente_apellidos} onChange={(e) => setPac({ ...pac, paciente_apellidos: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Sexo</Label>
              <Select value={pac.paciente_sexo || undefined} onValueChange={(v) => setPac({ ...pac, paciente_sexo: v as "M" | "F" })}>
                <SelectTrigger>
                  <SelectValue placeholder="Elegir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="F">Femenino</SelectItem>
                  <SelectItem value="M">Masculino</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pnac">Fecha de nacimiento</Label>
              <Input id="pnac" type="date" value={pac.fecha_nacimiento} onChange={(e) => setPac({ ...pac, fecha_nacimiento: e.target.value })} />
            </div>
          </div>
          <Button size="sm" variant="outline" disabled={guardar.isPending || !pacienteCambio || !completo} onClick={() => guardar.mutate(pacienteCambios())}>
            Guardar datos del paciente
          </Button>
        </div>

        <div>
          <p className="field-label">Estado</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ESTADOS_CITA) as EstadoCita[]).map((e) => (
              <Button
                key={e}
                size="sm"
                variant={cita.estado === e ? "default" : "outline"}
                disabled={guardar.isPending || cita.estado === e || (e === "confirmada" && !completo)}
                title={e === "confirmada" && !completo ? "Completa los datos del paciente" : undefined}
                onClick={() => cambiarEstado(e)}
              >
                {ESTADOS_CITA[e].label}
              </Button>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-lg border p-3">
          <p className="field-label">Devellab</p>
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${dev.clase}`}>{dev.label}</span>
          {cita.devellab_estado === "pendiente" && !esHoy && <p className="text-xs text-muted-foreground">Se enviará el {formatDate(cita.fecha)} a la hora de envío configurada.</p>}
          {cita.devellab_order_id && <p>Orden Devellab: {cita.devellab_order_id}</p>}
          {cita.devellab_enviada_at && <p className="text-xs text-muted-foreground">Enviada {formatDateTime(cita.devellab_enviada_at)}</p>}
          {cita.devellab_error && cita.devellab_estado !== "enviada" && <p className="text-xs text-danger">{cita.devellab_error}</p>}
          {cita.pago_estado === "pagado" && cita.devellab_estado !== "enviada" && (
            <p className="text-xs text-muted-foreground">Pagada en línea: el pago se aplica a la orden en cuanto se cree en Devellab.</p>
          )}
          {cita.devellab_pago_estado === "aplicado" && (
            <p className="text-xs text-success">
              Pago aplicado en Devellab{cita.devellab_payment_id ? ` (pago ${cita.devellab_payment_id})` : ""}
              {cita.devellab_pago_at ? ` · ${formatDateTime(cita.devellab_pago_at)}` : ""}
            </p>
          )}
          {cita.devellab_pago_estado === "pendiente" && <p className="text-xs text-muted-foreground">Pago por aplicar en Devellab (siguiente pasada).</p>}
          {cita.devellab_pago_estado === "cancelado" && <p className="text-xs text-muted-foreground">Pago resuelto a mano en Devellab.</p>}
          {cita.devellab_pago_estado === "revisar" && (
            <div className="space-y-2 rounded-md bg-danger-soft p-2">
              <p className="text-xs text-danger">Pago por revisar en Devellab: {cita.devellab_pago_error}</p>
              <div className="flex flex-wrap gap-2">
                {cita.pago_estado === "pagado" && (
                  <>
                    <Button size="sm" variant="outline" disabled={pagoDev.isPending} onClick={() => pagoDev.mutate("reintentar")}>
                      Reintentar pago
                    </Button>
                    <Button size="sm" variant="outline" disabled={pagoDev.isPending} onClick={() => pagoDev.mutate("aplicado")}>
                      Ya está pagada allá
                    </Button>
                  </>
                )}
                {cita.pago_estado !== "pagado" && (
                  <Button size="sm" variant="outline" disabled={pagoDev.isPending} onClick={() => pagoDev.mutate("resuelto")}>
                    Ya lo cancelé allá
                  </Button>
                )}
              </div>
            </div>
          )}
          {puedeEnviarYa && (
            <Button size="sm" variant="outline" disabled={enviar.isPending} onClick={() => enviar.mutate()}>
              {cita.devellab_estado === "pendiente" ? "Enviar ahora" : "Reintentar"}
            </Button>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notas">Notas</Label>
          <Textarea id="notas" value={notas} onChange={(e) => setNotas(e.target.value)} rows={3} />
          <Button size="sm" variant="outline" disabled={guardar.isPending || notas === (cita.notas ?? "")} onClick={() => guardar.mutate({ notas: notas.trim() || null })}>
            Guardar notas
          </Button>
        </div>
        <div className="flex gap-4 text-sm">
          <Link to="/pacientes" search={{ id: cita.lead_id }} className="text-primary hover:underline">
            Ver paciente
          </Link>
          {cita.conversacion_id && (
            <Link to="/conversaciones/$id" params={{ id: cita.conversacion_id }} className="text-primary hover:underline">
              Ver conversación
            </Link>
          )}
        </div>
      </div>
    </>
  );
}

/** Hora de envío, encendido y la sucursal de Devellab de cada sucursal. */
function ConfigEnvio() {
  const qc = useQueryClient();
  const { data: cfg } = useQuery({ queryKey: ["configuracion"], queryFn: configuracionApi.ver });
  const { data: sucursales = [] } = useQuery({ queryKey: ["sucursales"], queryFn: sucursalesApi.lista });
  const [hora, setHora] = useState("");
  const [branches, setBranches] = useState<Record<string, string>>({});
  useEffect(() => {
    if (cfg) setHora(cfg.devellab_hora_envio);
  }, [cfg]);
  useEffect(() => {
    setBranches(Object.fromEntries(sucursales.map((s) => [s.id, s.devellab_branch_id == null ? "" : String(s.devellab_branch_id)])));
  }, [sucursales]);

  const guardarCfg = useMutation({
    mutationFn: configuracionApi.actualizar,
    onSuccess: () => {
      toast.success("Configuración guardada");
      qc.invalidateQueries({ queryKey: ["configuracion"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });
  const guardarBranch = useMutation({
    mutationFn: ({ id, v }: { id: string; v: string }) => sucursalesApi.actualizar(id, { devellab_branch_id: v.trim() ? Number(v) : null }),
    onSuccess: () => {
      toast.success("Sucursal actualizada");
      qc.invalidateQueries({ queryKey: ["sucursales"] });
      qc.invalidateQueries({ queryKey: ["configuracion"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  if (!cfg) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Envío de citas a Devellab</DialogTitle>
        <DialogDescription>
          Devellab registra cada orden con la fecha en que se crea, así que las citas se envían el día de la cita (hora de Mexicali); el paciente se crea allá en ese momento si
          aún no existe. Las agendadas para el mismo día se envían en cuanto se agendan.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4 text-sm">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="activo">Envío automático</Label>
          <Switch id="activo" checked={cfg.devellab_envio_activo} disabled={guardarCfg.isPending} onCheckedChange={(v) => guardarCfg.mutate({ devellab_envio_activo: v })} />
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="hora">Hora de envío (Mexicali)</Label>
            <Input id="hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="w-32" />
          </div>
          <Button size="sm" variant="outline" disabled={guardarCfg.isPending || !hora || hora === cfg.devellab_hora_envio} onClick={() => guardarCfg.mutate({ devellab_hora_envio: hora })}>
            Guardar hora
          </Button>
        </div>
        <div className="rounded-lg border p-3 text-xs">
          <p>
            En fila: {cfg.cola.pendientes} · con error: {cfg.cola.errores} · vencidas: {cfg.cola.vencidas}
          </p>
          {!cfg.vigilante_en_este_proceso && <p className="text-warning-foreground">El vigilante no corre en este servidor (falta DEVELLAB_ENVIO=1).</p>}
          {!cfg.customer_configurado && <p className="text-danger">Falta DEVELLAB_CUSTOMER_ID en el servidor: las citas quedarán con error.</p>}
          {cfg.sucursales_sin_branch > 0 && <p className="text-danger">{cfg.sucursales_sin_branch} sucursal(es) sin id de Devellab.</p>}
        </div>
        <div>
          <p className="field-label">Id de sucursal en Devellab</p>
          <ul className="divide-y rounded-lg border">
            {sucursales.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span>{s.nombre}</span>
                <span className="flex items-center gap-2">
                  <Input
                    inputMode="numeric"
                    className="h-8 w-20"
                    value={branches[s.id] ?? ""}
                    onChange={(e) => setBranches({ ...branches, [s.id]: e.target.value.replace(/\D/g, "") })}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={guardarBranch.isPending || (branches[s.id] ?? "") === (s.devellab_branch_id == null ? "" : String(s.devellab_branch_id))}
                    onClick={() => guardarBranch.mutate({ id: s.id, v: branches[s.id] ?? "" })}
                  >
                    Guardar
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="field-label">{label}</p>
      <p>{children}</p>
    </div>
  );
}

// Estudios sin match en el catálogo: mientras haya alguno la cita no sale a Devellab
// (devellab_estado 'revisar'). Cada uno se agrega desde el catálogo o se quita.
function PorConfirmar({ cita }: { cita: Cita }) {
  const qc = useQueryClient();
  const pendientes = cita.estudios_por_confirmar ?? [];
  const yaEnDevellab = cita.devellab_estado === "enviada" || cita.devellab_estado === "enviando";
  const [abierto, setAbierto] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const busqueda = q.trim();
  const resultados = useQuery({
    queryKey: ["servicios-buscar", busqueda],
    queryFn: () => catalogoApi.servicios({ q: busqueda, activo: "1" }),
    enabled: !!abierto && busqueda.length >= 2,
    staleTime: 60_000,
  });
  const resolver = useMutation({
    mutationFn: (d: { asignar?: { texto: string; servicio_id: string }[]; quitar?: string[] }) => citasApi.porConfirmar(cita.folio, d),
    onSuccess: (r) => {
      toast.success(r.estudios_por_confirmar.length ? "Listo" : r.devellab_estado === "pendiente" ? "Estudios resueltos: la cita ya se puede enviar a Devellab" : "Estudios resueltos");
      setAbierto(null);
      setQ("");
      qc.invalidateQueries({ queryKey: ["citas"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  return (
    <div className="mt-2 rounded-lg border border-red-300 bg-red-50 p-2.5 dark:border-red-800 dark:bg-red-950/40">
      <p className="text-xs font-medium">
        No están en el catálogo en línea.{" "}
        {yaEnDevellab
          ? "La cita ya está en Devellab: agrégalos allá."
          : "La cita no se envía a Devellab hasta que agregues cada uno desde el catálogo o lo quites."}
      </p>
      <ul className="mt-2 space-y-2">
        {pendientes.map((texto) => (
          <li key={texto} className="rounded-md border bg-background p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{texto}</span>
              {!yaEnDevellab && (
                <span className="flex shrink-0 gap-1">
                  <Button size="sm" variant="outline" onClick={() => { setAbierto(abierto === texto ? null : texto); setQ(""); }}>
                    Agregar del catálogo
                  </Button>
                  <Button size="sm" variant="ghost" disabled={resolver.isPending} onClick={() => resolver.mutate({ quitar: [texto] })}>
                    Quitar
                  </Button>
                </span>
              )}
            </div>
            {abierto === texto && (
              <div className="mt-2 space-y-1">
                <Input autoFocus placeholder="Buscar en el catálogo (nombre o clave)" value={q} onChange={(e) => setQ(e.target.value)} />
                {busqueda.length >= 2 && (
                  <ul className="max-h-56 divide-y overflow-y-auto rounded-md border">
                    {resultados.isLoading && <li className="px-2 py-1.5 text-muted-foreground">Buscando…</li>}
                    {resultados.data?.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">Sin resultados</li>}
                    {resultados.data?.slice(0, 20).map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          className="flex w-full justify-between px-2 py-1.5 text-left hover:bg-muted disabled:opacity-50"
                          disabled={resolver.isPending}
                          onClick={() => resolver.mutate({ asignar: [{ texto, servicio_id: s.id }] })}
                        >
                          <span>{s.nombre}</span>
                          <span className="text-muted-foreground">{money(s.precio)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
