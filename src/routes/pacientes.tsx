import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { ESTADOS_CITA, money, pacientesApi, type PacienteDetalle } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { PageHeader } from "@/components/AppLayout";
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

function Pacientes() {
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: "/pacientes" });
  const [q, setQ] = useState("");
  const { data: pacientes = [], isLoading } = useQuery({ queryKey: ["pacientes", q.trim()], queryFn: () => pacientesApi.lista(q.trim() || undefined) });

  return (
    <div>
      <PageHeader
        title="Pacientes"
        description="Personas con al menos una cita agendada (desde el sitio, el chat o el panel)."
        actions={
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, teléfono o correo" className="w-72 pl-8" />
          </div>
        }
      />
      <div className="p-6">
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Paciente</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead className="text-right">Citas</TableHead>
                <TableHead>Última</TableHead>
                <TableHead>Próxima</TableHead>
                <TableHead>Registro</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">Cargando…</TableCell>
                </TableRow>
              )}
              {!isLoading && pacientes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">{q ? "Sin resultados." : "Aún no hay pacientes con cita."}</TableCell>
                </TableRow>
              )}
              {pacientes.map((p) => (
                <TableRow key={p.id} className="cursor-pointer" onClick={() => navigate({ search: { id: p.id } })}>
                  <TableCell className="font-medium">
                    {p.nombre}
                    {p.empresa && <span className="block text-xs text-muted-foreground">{p.empresa}</span>}
                  </TableCell>
                  <TableCell>{p.telefono}</TableCell>
                  <TableCell>{p.email || "—"}</TableCell>
                  <TableCell className="text-right">{p.citas}</TableCell>
                  <TableCell>{p.ultima_cita ? formatDate(p.ultima_cita) : "—"}</TableCell>
                  <TableCell>{p.proxima_cita ? <span className="font-medium text-primary">{formatDate(p.proxima_cita)}</span> : "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(p.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
      <Sheet open={!!id} onOpenChange={(o) => !o && navigate({ search: {} })}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">{id && <Detalle id={id} />}</SheetContent>
      </Sheet>
    </div>
  );
}

function Detalle({ id }: { id: number }) {
  const { data } = useQuery({ queryKey: ["paciente", id], queryFn: () => pacientesApi.detalle(id) });
  if (!data) return <p className="p-4 text-sm text-muted-foreground">Cargando…</p>;
  return <DetalleCargado key={id} d={data} />;
}

function DetalleCargado({ d }: { d: PacienteDetalle }) {
  const qc = useQueryClient();
  const p = d.paciente;
  const [form, setForm] = useState({ nombre: p.nombre, email: p.email ?? "", empresa: p.empresa ?? "", requiere_factura: !!p.requiere_factura });
  useEffect(() => setForm({ nombre: p.nombre, email: p.email ?? "", empresa: p.empresa ?? "", requiere_factura: !!p.requiere_factura }), [p]);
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
        <SheetTitle>{p.nombre}</SheetTitle>
        <p className="text-sm text-muted-foreground">
          {p.telefono} · registrado {formatDateTime(p.created_at)} por {p.canal}
        </p>
      </SheetHeader>
      <div className="space-y-6 px-4 pb-6 text-sm">
        <div className="space-y-3 rounded-lg border p-3">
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
        </div>

        <section>
          <h3 className="mb-2 font-semibold">Citas ({d.citas.length})</h3>
          <ul className="space-y-2">
            {d.citas.map((c) => (
              <li key={c.folio} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    {formatDate(c.fecha)} · {c.hora}
                  </span>
                  <span className={cn("rounded px-1.5 py-0.5 text-xs", ESTADOS_CITA[c.estado].clase)}>{ESTADOS_CITA[c.estado].label}</span>
                </div>
                <p className="text-muted-foreground">
                  {c.sucursal} · {c.folio} · {c.canal}
                </p>
                {c.estudios && <p className="mt-1">{c.estudios}</p>}
                {c.notas && <p className="mt-1 text-muted-foreground">Notas: {c.notas}</p>}
              </li>
            ))}
          </ul>
        </section>

        {d.cotizaciones.length > 0 && (
          <section>
            <h3 className="mb-2 font-semibold">Cotizaciones ({d.cotizaciones.length})</h3>
            <ul className="divide-y rounded-lg border">
              {d.cotizaciones.map((q) => (
                <li key={q.folio} className="flex justify-between px-3 py-2">
                  <span>
                    {q.folio} <span className="text-muted-foreground">· {q.estado} · {formatDate(q.created_at)}</span>
                  </span>
                  <span>{money(q.subtotal)}{q.con_pendientes ? "*" : ""}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {d.conversaciones.length > 0 && (
          <section>
            <h3 className="mb-2 font-semibold">Conversaciones ({d.conversaciones.length})</h3>
            <ul className="divide-y rounded-lg border">
              {d.conversaciones.map((c) => (
                <li key={c.unique_id}>
                  <Link to="/conversaciones" search={{ id: c.unique_id }} className="flex justify-between px-3 py-2 hover:bg-muted/60">
                    <span className="capitalize">{c.canal} · {formatDateTime(c.updated_at)}</span>
                    <span className="text-muted-foreground">{c.mensajes} msj</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
