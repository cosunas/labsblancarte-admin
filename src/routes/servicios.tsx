import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { catalogoApi, money, type ServicioFila } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { cn } from "@/lib/utils";
import { PageHeader, Panel } from "@/components/ui-kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EditorServicio } from "@/components/servicios/EditorServicio";
import { ActualizarDevellab } from "@/components/servicios/ActualizarDevellab";
import { useAuth } from "@/auth/AuthContext";

type Busqueda = { id?: string };

export const Route = createFileRoute("/servicios")({
  validateSearch: (s: Record<string, unknown>): Busqueda => (typeof s.id === "string" ? { id: s.id } : {}),
  component: Servicios,
});

const TODOS = "todos";

function Servicios() {
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const [q, setQ] = useState("");
  const [categoria, setCategoria] = useState(TODOS);
  const [tipo, setTipo] = useState(TODOS);
  const [activo, setActivo] = useState(TODOS);
  const [sinPrecio, setSinPrecio] = useState(false);
  const { id: idBuscado } = Route.useSearch();
  const navigate = useNavigate({ from: "/servicios" });
  const [editando, setEditandoEstado] = useState<string | "nuevo" | null>(idBuscado ?? null);
  useEffect(() => setEditandoEstado(idBuscado ?? null), [idBuscado]);
  const setEditando = (v: string | "nuevo" | null) => {
    setEditandoEstado(v);
    if (idBuscado) navigate({ search: {} });
  };

  const { data: categorias = [] } = useQuery({ queryKey: ["categorias"], queryFn: catalogoApi.categorias });
  const filtros = {
    q: q.trim() || undefined,
    categoria: categoria === TODOS ? undefined : categoria,
    tipo: tipo === TODOS ? undefined : tipo,
    activo: activo === TODOS ? undefined : activo,
    sin_precio: sinPrecio ? "1" : undefined,
  };
  const { data: servicios = [], isLoading } = useQuery({ queryKey: ["servicios", filtros], queryFn: () => catalogoApi.servicios(filtros) });

  const alternarActivo = async (s: ServicioFila) => {
    try {
      await catalogoApi.actualizar(s.id, { activo: !s.activo });
      toast.success(s.activo ? `${s.nombre} desactivado` : `${s.nombre} activado`);
      qc.invalidateQueries({ queryKey: ["servicios"] });
    } catch (err) {
      toast.error(errorDe(err));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Catálogo"
        title="Servicios"
        description={`${servicios.length} estudios y perfiles. Los cambios se ven en el sitio y en el chat en menos de 2 minutos.`}
        actions={
          <div className="flex items-start gap-2">
            {usuario?.rol === "admin" && <ActualizarDevellab />}
            <Button onClick={() => setEditando("nuevo")}>
              <Plus className="h-4 w-4" /> Nuevo servicio
            </Button>
          </div>
        }
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar nombre, id o alias" className="w-64 pl-8" />
          </div>
          <Select value={categoria} onValueChange={setCategoria}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todas las categorías</SelectItem>
              {categorias.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={tipo} onValueChange={setTipo}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Estudios y perfiles</SelectItem>
              <SelectItem value="estudio">Estudios</SelectItem>
              <SelectItem value="perfil">Perfiles</SelectItem>
            </SelectContent>
          </Select>
          <Select value={activo} onValueChange={setActivo}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Activos e inactivos</SelectItem>
              <SelectItem value="1">Activos</SelectItem>
              <SelectItem value="0">Inactivos</SelectItem>
            </SelectContent>
          </Select>
          <label className="ml-2 flex items-center gap-2 text-sm">
            <Switch checked={sinPrecio} onCheckedChange={setSinPrecio} /> Sin precio
          </label>
        </div>

        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Servicio</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Muestra</TableHead>
                <TableHead>Ayuno</TableHead>
                <TableHead>Entrega</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-center">Activo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={8} className="text-muted-foreground">Cargando…</TableCell></TableRow>
              )}
              {!isLoading && servicios.length === 0 && (
                <TableRow><TableCell colSpan={8} className="text-muted-foreground">Sin resultados.</TableCell></TableRow>
              )}
              {servicios.map((s) => (
                <TableRow key={s.id} className={cn("cursor-pointer", !s.activo && "opacity-55")} onClick={() => setEditando(s.id)}>
                  <TableCell>
                    <p className="font-medium">{s.nombre}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.id}
                      {s.tipo === "perfil" && ` · perfil de ${s.componentes}`}
                    </p>
                  </TableCell>
                  <TableCell>{s.categoria}</TableCell>
                  <TableCell className="capitalize">{s.muestra || "—"}</TableCell>
                  <TableCell>{s.ayuno_horas == null ? "—" : s.ayuno_horas ? `${s.ayuno_horas} h` : "Sin ayuno"}</TableCell>
                  <TableCell>{s.tiempo_entrega_dias == null ? "No definido" : s.tiempo_entrega_dias ? `${s.tiempo_entrega_dias} d` : "Mismo día"}</TableCell>
                  <TableCell className="text-right">
                    <span className={cn(s.precio == null && "text-danger")}>{money(s.precio)}</span>
                    {s.precio != null && !!s.precio_referencia && <span className="block text-xs text-warning-foreground">referencia</span>}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {!!s.popular && <span className="rounded bg-info-soft px-1.5 text-xs text-info">Popular</span>}
                      <span className={cn("rounded px-1.5 text-xs", s.revisado ? "bg-success-soft text-success" : "bg-muted text-muted-foreground")}>
                        {s.revisado ? "Revisado" : "Sin revisar"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                    <Switch checked={!!s.activo} onCheckedChange={() => alternarActivo(s)} aria-label="Activo" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </div>
      <Sheet open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {editando && <EditorServicio key={editando} id={editando === "nuevo" ? null : editando} categorias={categorias} onListo={() => setEditando(null)} />}
        </SheetContent>
      </Sheet>
    </>
  );
}
