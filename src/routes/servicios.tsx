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
import { Checkbox } from "@/components/ui/checkbox";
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
  // Usuario de sucursal: solo consulta (el API rechaza las ediciones).
  const admin = usuario?.rol === "admin";
  const [q, setQ] = useState("");
  const [categoria, setCategoria] = useState(TODOS);
  const [tipo, setTipo] = useState(TODOS);
  // Por omisión solo activos: los estudios publicados, como en el PDF del catálogo.
  const [activo, setActivo] = useState("1");
  const [sinPrecio, setSinPrecio] = useState(false);
  const [marcados, setMarcados] = useState(TODOS);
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
    seleccionado: marcados === TODOS ? undefined : marcados,
    orden: "alfabetico" as const,
  };
  const { data: servicios = [], isLoading } = useQuery({ queryKey: ["servicios", filtros], queryFn: () => catalogoApi.servicios(filtros) });
  const nMarcados = servicios.filter((s) => s.seleccionado).length;

  // Casilla (servicios.seleccionado): solo lo marcado se ofrece en el chat, WhatsApp, el
  // cotizador y el sitio (2026-12-16). Un perfil marcado cubre todo lo que incluye.
  const alternarSeleccion = async (s: ServicioFila, valor: boolean) => {
    const poner = (v: boolean) =>
      qc.setQueryData<ServicioFila[]>(["servicios", filtros], (lista) => lista?.map((x) => (x.id === s.id ? { ...x, seleccionado: v ? 1 : 0 } : x)));
    poner(valor);
    try {
      await catalogoApi.actualizar(s.id, { seleccionado: valor });
    } catch (err) {
      poner(!valor);
      toast.error(errorDe(err));
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Catálogo"
        title="Servicios"
        description={
          admin
            ? `${servicios.length} estudios y perfiles en orden alfabético · ${nMarcados} marcados. Solo lo marcado se ofrece en el chat, WhatsApp y el sitio (un perfil marcado se ofrece completo); "Actualizar estudios" solo refresca lo marcado. Las marcas y las ediciones de la ficha sí se ven en el sitio y el chat en menos de 2 minutos.`
            : `${servicios.length} estudios y perfiles en orden alfabético. Solo consulta.`
        }
        actions={
          admin && (
            <div className="flex items-start gap-2">
              <ActualizarDevellab />
              <Button onClick={() => setEditando("nuevo")}>
                <Plus className="h-4 w-4" /> Nuevo servicio
              </Button>
            </div>
          )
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
          <Select value={marcados} onValueChange={setMarcados}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Marcados y sin marcar</SelectItem>
              <SelectItem value="1">Marcados</SelectItem>
              <SelectItem value="0">Sin marcar</SelectItem>
            </SelectContent>
          </Select>
          <label className="ml-2 flex items-center gap-2 text-sm">
            <Switch checked={sinPrecio} onCheckedChange={setSinPrecio} /> Sin precio
          </label>
        </div>

        {/* Misma tabla que el PDF del catálogo (Público General, orden alfabético) + casilla de selección. */}
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 text-center">
                  <span className="sr-only">Marcado para sitio y agente</span>
                </TableHead>
                <TableHead className="w-10 text-right">#</TableHead>
                <TableHead>Estudio</TableHead>
                <TableHead>ID Devellab</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Muestra</TableHead>
                <TableHead>Entrega</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead className="min-w-[20rem]">Indicaciones (Devellab)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={10} className="text-muted-foreground">Cargando…</TableCell></TableRow>
              )}
              {!isLoading && servicios.length === 0 && (
                <TableRow><TableCell colSpan={10} className="text-muted-foreground">Sin resultados.</TableCell></TableRow>
              )}
              {servicios.map((s, i) => (
                <TableRow key={s.id} className={cn("cursor-pointer align-top", !s.activo && "opacity-55")} onClick={() => setEditando(s.id)}>
                  <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={!!s.seleccionado}
                      disabled={!admin}
                      onCheckedChange={(v) => alternarSeleccion(s, v === true)}
                      aria-label={`Marcar ${s.nombre}`}
                    />
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="font-medium">{s.nombre}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{s.devellab_id ?? "—"}</TableCell>
                  <TableCell>{s.categoria}</TableCell>
                  <TableCell className="whitespace-nowrap">{s.tipo === "perfil" ? `Perfil (${s.componentes})` : "Estudio"}</TableCell>
                  <TableCell className="capitalize">{s.muestra || "Por confirmar"}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {s.tiempo_entrega_dias == null ? "No definido" : s.tiempo_entrega_dias === 0 ? "Mismo día" : `${s.tiempo_entrega_dias} ${s.tiempo_entrega_dias === 1 ? "día" : "días"}`}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    <span className={cn(s.precio == null && "text-danger")}>{money(s.precio)}</span>
                  </TableCell>
                  <TableCell className="whitespace-pre-line text-xs text-muted-foreground">{s.preparacion?.trim() || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      </div>
      <Sheet open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {editando && <EditorServicio key={editando} id={editando === "nuevo" ? null : editando} categorias={categorias} onListo={() => setEditando(null)} soloLectura={!admin} />}
        </SheetContent>
      </Sheet>
    </>
  );
}
