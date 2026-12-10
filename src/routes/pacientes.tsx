import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { ESTADOS_CITA, money, pacientesApi, type PacienteDetalle } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { useAuth } from "@/auth/AuthContext";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { BorrarConConfirmacion, EmptyState, ErrorState, LoadingState, PageHeader, Panel, Section } from "@/components/ui-kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Busqueda = { id?: number };

export const Route = createFileRoute("/pacientes")({
  validateSearch: (s: Record<string, unknown>): Busqueda => (Number(s.id) > 0 ? { id: Number(s.id) } : {}),
  component: Pacientes,
});

/** Texto de confirmación al borrar: qué más se va con el paciente. */
function DescripcionBorrado({ nombre, citas, cotizaciones }: { nombre: string; citas: number; cotizaciones?: number }) {
  const partes = [`${citas} cita${citas === 1 ? "" : "s"}`];
  if (cotizaciones !== undefined) partes.push(`${cotizaciones} cotizaci${cotizaciones === 1 ? "ón" : "ones"}`);
  return (
    <>
      <p>
        Se borran <b>{nombre}</b>, sus datos de contacto,{" "}
        {cotizaciones === undefined ? `${citas === 1 ? "su cita" : `sus ${partes[0]}`} y sus cotizaciones` : partes.join(" y ")}. No se puede deshacer.
      </p>
      <p>Sus conversaciones del chat se conservan, como visitante.</p>
    </>
  );
}

function Pacientes() {
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: "/pacientes" });
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";
  const [q, setQ] = useState("");
  const datos = useQuery({ queryKey: ["pacientes", q.trim()], queryFn: () => pacientesApi.lista(q.trim() || undefined), placeholderData: (prev) => prev });

  const borrar = async (pid: number) => {
    const r = await pacientesApi.borrar(pid);
    toast.success(`Paciente eliminado${r.citas ? ` con ${r.citas} cita${r.citas === 1 ? "" : "s"}` : ""}`);
    if (id === pid) navigate({ search: {} });
    qc.invalidateQueries({ queryKey: ["pacientes"] });
    qc.invalidateQueries({ queryKey: ["citas"] });
    qc.invalidateQueries({ queryKey: ["conversaciones"] });
  };

  return (
    <>
      <PageHeader eyebrow="Agenda" title="Pacientes" description="Personas con al menos una cita agendada, desde el sitio, el chat o el panel." />

      <div className="mb-4 max-w-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nombre, teléfono o correo" className="pl-9" />
        </div>
      </div>

      {datos.isLoading ? (
        <LoadingState />
      ) : datos.error ? (
        <ErrorState error={datos.error} />
      ) : !datos.data?.length ? (
        <EmptyState>{q ? "Sin resultados." : "Aún no hay pacientes con cita."}</EmptyState>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted-foreground">{datos.data.length} pacientes</p>
          <Panel>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Teléfono</TableHead>
                  <TableHead className="hidden lg:table-cell">Correo</TableHead>
                  <TableHead className="text-right">Citas</TableHead>
                  <TableHead className="hidden md:table-cell">Última</TableHead>
                  <TableHead>Próxima</TableHead>
                  <TableHead className="hidden xl:table-cell">Registro</TableHead>
                  {esAdmin && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.data.map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => navigate({ search: { id: p.id } })}>
                    <TableCell>
                      <span className="font-semibold text-brand-ink">{p.nombre}</span>
                      {p.empresa && <span className="block text-xs text-muted-foreground">{p.empresa}</span>}
                    </TableCell>
                    <TableCell className="tabular">{p.telefono}</TableCell>
                    <TableCell className="hidden lg:table-cell">{p.email || "—"}</TableCell>
                    <TableCell className="tabular text-right">{p.citas}</TableCell>
                    <TableCell className="hidden md:table-cell">{p.ultima_cita ? formatDate(p.ultima_cita) : "—"}</TableCell>
                    <TableCell>{p.proxima_cita ? <span className="font-semibold text-primary">{formatDate(p.proxima_cita)}</span> : "—"}</TableCell>
                    <TableCell className="hidden text-muted-foreground xl:table-cell">{formatDate(p.created_at)}</TableCell>
                    {esAdmin && (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <BorrarConConfirmacion
                          etiqueta="Eliminar paciente"
                          titulo="¿Eliminar este paciente?"
                          descripcion={<DescripcionBorrado nombre={p.nombre} citas={p.citas} />}
                          onConfirmar={() => borrar(p.id)}
                        />
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </>
      )}

      <Sheet open={!!id} onOpenChange={(o) => !o && navigate({ search: {} })}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">{id && <Detalle id={id} onBorrar={esAdmin ? () => borrar(id) : undefined} />}</SheetContent>
      </Sheet>
    </>
  );
}

function Detalle({ id, onBorrar }: { id: number; onBorrar?: () => Promise<void> }) {
  const { data, error } = useQuery({ queryKey: ["paciente", id], queryFn: () => pacientesApi.detalle(id) });
  if (error) return <div className="p-4"><ErrorState error={error} /></div>;
  if (!data) return <p className="p-4 text-sm text-muted-foreground">Cargando…</p>;
  return <DetalleCargado key={id} d={data} onBorrar={onBorrar} />;
}

function DetalleCargado({ d, onBorrar }: { d: PacienteDetalle; onBorrar?: () => Promise<void> }) {
  const qc = useQueryClient();
  const p = d.paciente;
  const inicial = () => ({ nombre: p.nombre, email: p.email ?? "", empresa: p.empresa ?? "", requiere_factura: !!p.requiere_factura });
  const [form, setForm] = useState(inicial);
  useEffect(() => setForm(inicial()), [p]); // eslint-disable-line react-hooks/exhaustive-deps
  const cambio = form.nombre !== p.nombre || form.email !== (p.email ?? "") || form.empresa !== (p.empresa ?? "") || form.requiere_factura !== !!p.requiere_factura;

  const guardar = useMutation({
    mutationFn: () =>
      pacientesApi.actualizar(p.id, { nombre: form.nombre.trim(), email: form.email.trim() || null, empresa: form.empresa.trim() || null, requiere_factura: form.requiere_factura }),
    onSuccess: () => {
      toast.success("Paciente actualizado");
      qc.invalidateQueries({ queryKey: ["paciente", p.id] });
      qc.invalidateQueries({ queryKey: ["pacientes"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  return (
    <>
      <SheetHeader>
        <p className="eyebrow">Paciente</p>
        <SheetTitle className="text-2xl font-extrabold uppercase text-brand-ink">{p.nombre}</SheetTitle>
        <p className="text-sm text-muted-foreground">
          {p.telefono} · registrado {formatDateTime(p.created_at)} por {p.canal}
        </p>
      </SheetHeader>
      <div className="space-y-4 px-4 pb-6 text-sm">
        <Section title="Datos de contacto">
          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre</Label>
            <Input id="nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="empresa">Empresa</Label>
              <Input id="empresa" value={form.empresa} onChange={(e) => setForm({ ...form, empresa: e.target.value })} />
            </div>
          </div>
          <label className="flex items-center gap-2">
            <Checkbox checked={form.requiere_factura} onCheckedChange={(v) => setForm({ ...form, requiere_factura: v === true })} />
            Requiere factura
          </label>
          <Button size="sm" disabled={!cambio || form.nombre.trim().length < 2 || guardar.isPending} onClick={() => guardar.mutate()}>
            Guardar cambios
          </Button>
        </Section>

        <Section title={`Citas (${d.citas.length})`}>
          <ul className="space-y-2">
            {d.citas.map((c) => (
              <li key={c.folio} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">
                    {formatDate(c.fecha)} · {c.hora}
                  </span>
                  <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", ESTADOS_CITA[c.estado].clase)}>{ESTADOS_CITA[c.estado].label}</span>
                </div>
                <p className="text-muted-foreground">
                  {c.sucursal} · {c.folio} · {c.canal}
                </p>
                {c.estudios && <p className="mt-1">{c.estudios}</p>}
                {c.notas && <p className="mt-1 text-muted-foreground">Notas: {c.notas}</p>}
              </li>
            ))}
          </ul>
        </Section>

        {d.cotizaciones.length > 0 && (
          <Section title={`Cotizaciones (${d.cotizaciones.length})`}>
            <ul className="divide-y rounded-lg border">
              {d.cotizaciones.map((q) => (
                <li key={q.folio} className="flex justify-between px-3 py-2">
                  <span>
                    {q.folio} <span className="text-muted-foreground">· {q.estado} · {formatDate(q.created_at)}</span>
                  </span>
                  <span className="tabular">
                    {money(q.subtotal)}
                    {q.con_pendientes ? "*" : ""}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {d.conversaciones.length > 0 && (
          <Section title={`Conversaciones (${d.conversaciones.length})`}>
            <ul className="divide-y rounded-lg border">
              {d.conversaciones.map((c) => (
                <li key={c.unique_id}>
                  <Link to="/conversaciones/$id" params={{ id: c.unique_id }} className="flex justify-between px-3 py-2 hover:bg-muted/60">
                    <span className="capitalize">
                      {c.canal} · {formatDateTime(c.updated_at)}
                    </span>
                    <span className="text-muted-foreground">{c.mensajes} mensajes</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {onBorrar && (
          <div className="flex justify-end border-t pt-4">
            <BorrarConConfirmacion
              variante="boton"
              etiqueta="Eliminar paciente"
              titulo="¿Eliminar este paciente?"
              descripcion={<DescripcionBorrado nombre={p.nombre} citas={d.citas.length} cotizaciones={d.cotizaciones.length} />}
              onConfirmar={onBorrar}
            />
          </div>
        )}
      </div>
    </>
  );
}
