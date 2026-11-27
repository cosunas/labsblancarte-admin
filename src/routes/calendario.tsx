import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import esLocale from "@fullcalendar/core/locales/es";
import type { EventDropArg, EventInput } from "@fullcalendar/core";
import { toast } from "sonner";
import { ESTADOS_CITA, citasApi, money, sucursalesApi, type Cita, type EstadoCita } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/ui-kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/calendario")({ component: Calendario });

const TODAS = "todas";
const sumarMin = (hora: string, min: number) => {
  const [h, m] = hora.split(":").map(Number);
  const t = h * 60 + m + min;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

function Calendario() {
  const qc = useQueryClient();
  const [rango, setRango] = useState<{ desde: string; hasta: string } | null>(null);
  const [sucursal, setSucursal] = useState(TODAS);
  const [verCanceladas, setVerCanceladas] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);

  const { data: sucursales = [] } = useQuery({ queryKey: ["sucursales"], queryFn: sucursalesApi.lista });
  const filtros = { ...rango, sucursal: sucursal === TODAS ? undefined : sucursal };
  const { data: citas = [] } = useQuery({
    queryKey: ["citas", filtros],
    queryFn: () => citasApi.lista(filtros),
    enabled: !!rango,
    refetchInterval: 60_000,
  });

  const eventos: EventInput[] = useMemo(
    () =>
      citas
        .filter((c) => verCanceladas || c.estado !== "cancelada")
        .map((c) => ({
          id: c.folio,
          title: `${c.nombre}${sucursal === TODAS ? ` · ${c.sucursal}` : ""}`,
          start: `${c.fecha}T${c.hora}`,
          end: `${c.fecha}T${sumarMin(c.hora, c.slot_min || 15)}`,
          backgroundColor: ESTADOS_CITA[c.estado].color,
          borderColor: ESTADOS_CITA[c.estado].color,
          editable: c.estado === "pendiente" || c.estado === "confirmada",
        })),
    [citas, verCanceladas, sucursal],
  );

  const mover = useMutation({
    mutationFn: ({ folio, fecha, hora }: { folio: string; fecha: string; hora: string }) => citasApi.actualizar(folio, { fecha, hora }),
    onSuccess: () => {
      toast.success("Cita reagendada");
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
        description="Citas agendadas desde el sitio y el chat. Arrastra una cita para reagendarla."
        actions={
          <>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={verCanceladas} onChange={(e) => setVerCanceladas(e.target.checked)} />
              Ver canceladas
            </label>
            <Select value={sucursal} onValueChange={setSucursal}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS}>Todas las sucursales</SelectItem>
                {sucursales.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
      />
      <div className="mb-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
        {Object.entries(ESTADOS_CITA).map(([k, v]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.color }} />
            {v.label}
          </span>
        ))}
      </div>
      <div className="h-[calc(100dvh-18rem)] min-h-[34rem] lg:h-[calc(100dvh-15.5rem)]">
        <div className="h-full rounded-xl border bg-card p-3 shadow-sm">
          <FullCalendar
            plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]}
            locale={esLocale}
            initialView="timeGridWeek"
            headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" }}
            height="100%"
            slotMinTime="06:00:00"
            scrollTime="07:00:00"
            slotMaxTime="21:00:00"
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
      <Sheet open={!!cita} onOpenChange={(o) => !o && setAbierta(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">{cita && <DetalleCita cita={cita} />}</SheetContent>
      </Sheet>
    </>
  );
}

function DetalleCita({ cita }: { cita: Cita }) {
  const qc = useQueryClient();
  const [notas, setNotas] = useState(cita.notas ?? "");
  const guardar = useMutation({
    mutationFn: (d: { estado?: EstadoCita; notas?: string | null }) => citasApi.actualizar(cita.folio, d),
    onSuccess: () => {
      toast.success("Cita actualizada");
      qc.invalidateQueries({ queryKey: ["citas"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });
  const total = cita.estudios.reduce((s, e) => s + (e.precio ?? 0), 0);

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
          <Dato label="Nacimiento">{cita.fecha_nacimiento ? formatDate(cita.fecha_nacimiento) : "—"}</Dato>
          <Dato label="Orden médica">{cita.tiene_orden_medica ? "Sí" : "No"}</Dato>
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
            <p className="text-muted-foreground">Trae orden médica; los estudios se definen en sucursal.</p>
          )}
        </div>
        <div>
          <p className="field-label">Estado</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ESTADOS_CITA) as EstadoCita[]).map((e) => (
              <Button
                key={e}
                size="sm"
                variant={cita.estado === e ? "default" : "outline"}
                disabled={guardar.isPending || cita.estado === e}
                onClick={() => guardar.mutate({ estado: e })}
              >
                {ESTADOS_CITA[e].label}
              </Button>
            ))}
          </div>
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
            <Link to="/conversaciones" search={{ id: cita.conversacion_id }} className="text-primary hover:underline">
              Ver conversación
            </Link>
          )}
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
