import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { catalogoApi, money, type Categoria, type Opcion, type Servicio, type ServicioCambios } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

const MUESTRAS = ["sangre", "orina", "heces", "exudado", "sangre-orina", "semen", "esputo", "varias"];
const SIN = "sin";

type Form = {
  id: string;
  tipo: "estudio" | "perfil";
  categoria_id: string;
  nombre: string;
  nombre_en: string;
  alias: string;
  descripcion: string;
  descripcion_en: string;
  preparacion: string;
  muestra: string;
  tiempo_entrega_dias: string;
  precio: string;
  precio_referencia: boolean;
  opciones: { clave: string; valores: string }[];
  fuente_url: string;
  revisado: boolean;
  popular: boolean;
  activo: boolean;
  componentes: { id: string; nombre: string; precio: number | null }[];
};

const vacio = (categoria: string): Form => ({
  id: "", tipo: "estudio", categoria_id: categoria, nombre: "", nombre_en: "", alias: "", descripcion: "", descripcion_en: "",
  preparacion: "", muestra: SIN, tiempo_entrega_dias: "", precio: "", precio_referencia: false, opciones: [],
  fuente_url: "", revisado: false, popular: false, activo: true, componentes: [],
});

const deServicio = (s: Servicio): Form => ({
  id: s.id,
  tipo: s.tipo,
  categoria_id: s.categoria_id,
  nombre: s.nombre,
  nombre_en: s.nombre_en ?? "",
  alias: (s.alias ?? []).join(", "),
  descripcion: s.descripcion ?? "",
  descripcion_en: s.descripcion_en ?? "",
  preparacion: s.preparacion ?? "",
  muestra: s.muestra ?? SIN,
  tiempo_entrega_dias: s.tiempo_entrega_dias == null ? "" : String(s.tiempo_entrega_dias),
  precio: s.precio == null ? "" : String(s.precio),
  precio_referencia: !!s.precio_referencia,
  opciones: (s.opciones ?? []).map((o) => ({ clave: o.clave, valores: o.valores.join(", ") })),
  fuente_url: s.fuente_url ?? "",
  revisado: !!s.revisado,
  popular: !!s.popular,
  activo: !!s.activo,
  componentes: s.componentes.map((c) => ({ id: c.id, nombre: c.nombre, precio: c.precio })),
});

const texto = (v: string) => v.trim() || null;
const entero = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));
const lista = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean);

function aCambios(f: Form, nuevo: boolean): ServicioCambios {
  const opciones: Opcion[] = f.opciones.map((o) => ({ clave: o.clave.trim(), valores: lista(o.valores) })).filter((o) => o.clave && o.valores.length);
  return {
    ...(nuevo ? { id: f.id.trim() } : {}),
    tipo: f.tipo,
    categoria_id: f.categoria_id,
    nombre: f.nombre.trim(),
    nombre_en: texto(f.nombre_en),
    alias: lista(f.alias).length ? lista(f.alias) : null,
    descripcion: texto(f.descripcion),
    descripcion_en: texto(f.descripcion_en),
    preparacion: texto(f.preparacion),
    muestra: f.muestra === SIN ? null : f.muestra,
    tiempo_entrega_dias: entero(f.tiempo_entrega_dias),
    precio: f.precio.trim() === "" ? null : Number(f.precio),
    precio_referencia: f.precio_referencia,
    opciones: opciones.length ? opciones : null,
    fuente_url: texto(f.fuente_url),
    revisado: f.revisado,
    popular: f.popular,
    activo: f.activo,
    componentes: f.tipo === "perfil" ? f.componentes.map((c) => c.id) : [],
  };
}

export function EditorServicio({ id, categorias, onListo, soloLectura = false }: { id: string | null; categorias: Categoria[]; onListo: () => void; soloLectura?: boolean }) {
  const { data, isLoading } = useQuery({ queryKey: ["servicio", id], queryFn: () => catalogoApi.servicio(id!), enabled: !!id });
  if (id && (isLoading || !data)) {
    return (
      <div className="flex h-40 items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  return <Formulario servicio={data ?? null} categorias={categorias} onListo={onListo} soloLectura={soloLectura} />;
}

function Formulario({ servicio, categorias, onListo, soloLectura }: { servicio: Servicio | null; categorias: Categoria[]; onListo: () => void; soloLectura: boolean }) {
  const qc = useQueryClient();
  const nuevo = !servicio;
  const [f, setF] = useState<Form>(servicio ? deServicio(servicio) : vacio(categorias[0]?.id ?? ""));
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const guardar = useMutation({
    mutationFn: () => (nuevo ? catalogoApi.crear(aCambios(f, true)) : catalogoApi.actualizar(servicio.id, aCambios(f, false))),
    onSuccess: () => {
      toast.success(nuevo ? "Servicio creado" : "Servicio guardado");
      qc.invalidateQueries({ queryKey: ["servicios"] });
      qc.invalidateQueries({ queryKey: ["servicio"] });
      onListo();
    },
    onError: (err) => toast.error(errorDe(err, "No se pudo guardar")),
  });

  const valido = f.nombre.trim().length >= 2 && !!f.categoria_id && (!nuevo || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.id.trim()));

  return (
    <>
      <SheetHeader>
        <SheetTitle>{nuevo ? "Nuevo servicio" : servicio.nombre}</SheetTitle>
        {!nuevo && (
          <p className="text-xs text-muted-foreground">
            {servicio.id} · fuente {servicio.fuente_catalogo}
            {servicio.en_perfiles.length > 0 && ` · incluido en ${servicio.en_perfiles.map((p) => p.nombre).join(", ")}`}
          </p>
        )}
      </SheetHeader>

      <fieldset disabled={soloLectura} className="min-w-0 space-y-5 px-4 pb-24">
        <section className="grid grid-cols-2 gap-3">
          {nuevo && (
            <Campo label="Id (slug)" className="col-span-2" ayuda="Minúsculas y guiones, p. ej. perfil-tiroideo. No se puede cambiar después.">
              <Input value={f.id} onChange={(e) => set("id", e.target.value.toLowerCase().replace(/\s+/g, "-"))} placeholder="perfil-tiroideo" />
            </Campo>
          )}
          <Campo label="Nombre" className="col-span-2">
            <Input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} />
          </Campo>
          <Campo label="Nombre en inglés" className="col-span-2">
            <Input value={f.nombre_en} onChange={(e) => set("nombre_en", e.target.value)} />
          </Campo>
          <Campo label="Tipo">
            <Select value={f.tipo} onValueChange={(v) => set("tipo", v as Form["tipo"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="estudio">Estudio</SelectItem>
                <SelectItem value="perfil">Perfil / paquete</SelectItem>
              </SelectContent>
            </Select>
          </Campo>
          <Campo label="Categoría">
            <Select value={f.categoria_id} onValueChange={(v) => set("categoria_id", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {categorias.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
        </section>

        <section className="grid grid-cols-2 gap-3 rounded-lg border p-3">
          <Campo label="Precio (MXN)" ayuda="Vacío = lo confirma el laboratorio.">
            <Input type="number" min={0} step="0.01" value={f.precio} onChange={(e) => set("precio", e.target.value)} />
          </Campo>
          <div className="flex items-center gap-2 pt-5 text-sm">
            <Switch checked={f.precio_referencia} onCheckedChange={(v) => set("precio_referencia", v)} />
            Precio de referencia (por confirmar)
          </div>
          <Campo label="Muestra">
            <Select value={f.muestra} onValueChange={(v) => set("muestra", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SIN}>Sin definir</SelectItem>
                {MUESTRAS.map((m) => (
                  <SelectItem key={m} value={m} className="capitalize">{m}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
          <Campo label="Entrega (días)" ayuda="0 = mismo día.">
            <Input type="number" min={0} max={60} value={f.tiempo_entrega_dias} onChange={(e) => set("tiempo_entrega_dias", e.target.value)} />
          </Campo>
          <Campo label="Alias de búsqueda" ayuda="Separados por coma: BH, biometría…">
            <Input value={f.alias} onChange={(e) => set("alias", e.target.value)} />
          </Campo>
        </section>

        <section className="space-y-3">
          <Campo label="Descripción (qué mide y para qué sirve)">
            <Textarea rows={4} value={f.descripcion} onChange={(e) => set("descripcion", e.target.value)} />
          </Campo>
          <Campo label="Descripción en inglés">
            <Textarea rows={3} value={f.descripcion_en} onChange={(e) => set("descripcion_en", e.target.value)} />
          </Campo>
          <Campo label="Indicaciones (Devellab)" ayuda="Texto tal cual de Devellab, con el ayuno. Lo lee el agente y se muestra en la ficha del sitio. Actualizar estudios lo reemplaza con lo de Devellab.">
            <Textarea rows={4} value={f.preparacion} onChange={(e) => set("preparacion", e.target.value)} />
          </Campo>
          <Campo label="Fuente de la descripción (URL)">
            <Input value={f.fuente_url} onChange={(e) => set("fuente_url", e.target.value)} />
          </Campo>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="field-label mb-0">Variantes (p. ej. carga: 50 g, 75 g)</p>
            <Button size="sm" variant="outline" onClick={() => set("opciones", [...f.opciones, { clave: "", valores: "" }])}>
              <Plus className="h-3.5 w-3.5" /> Variante
            </Button>
          </div>
          {f.opciones.map((o, i) => (
            <div key={i} className="flex gap-2">
              <Input className="w-32" placeholder="clave" value={o.clave} onChange={(e) => set("opciones", f.opciones.map((x, j) => (j === i ? { ...x, clave: e.target.value } : x)))} />
              <Input placeholder="valores separados por coma" value={o.valores} onChange={(e) => set("opciones", f.opciones.map((x, j) => (j === i ? { ...x, valores: e.target.value } : x)))} />
              <Button size="icon" variant="ghost" onClick={() => set("opciones", f.opciones.filter((_, j) => j !== i))} aria-label="Quitar">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </section>

        {f.tipo === "perfil" && <Componentes valor={f.componentes} propio={f.id} onCambiar={(c) => set("componentes", c)} />}

        <section className="flex flex-wrap gap-6 rounded-lg border p-3 text-sm">
          <label className="flex items-center gap-2"><Switch checked={f.activo} onCheckedChange={(v) => set("activo", v)} /> Activo (visible en sitio y chat)</label>
          <label className="flex items-center gap-2"><Switch checked={f.popular} onCheckedChange={(v) => set("popular", v)} /> Popular</label>
          <label className="flex items-center gap-2"><Switch checked={f.revisado} onCheckedChange={(v) => set("revisado", v)} /> Ficha revisada por el laboratorio</label>
        </section>
      </fieldset>

      <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-card px-4 py-3">
        <Button variant="outline" onClick={onListo}>{soloLectura ? "Cerrar" : "Cancelar"}</Button>
        {!soloLectura && (
          <Button disabled={!valido || guardar.isPending} onClick={() => guardar.mutate()}>
            {guardar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {nuevo ? "Crear servicio" : "Guardar"}
          </Button>
        )}
      </div>
    </>
  );
}

function Componentes({ valor, propio, onCambiar }: { valor: Form["componentes"]; propio: string; onCambiar: (c: Form["componentes"]) => void }) {
  const [abierto, setAbierto] = useState(false);
  const { data: todos = [] } = useQuery({ queryKey: ["servicios", { activo: "1" }], queryFn: () => catalogoApi.servicios({ activo: "1" }) });
  const elegibles = todos.filter((s) => s.id !== propio && !valor.some((v) => v.id === s.id));
  const suma = valor.reduce((s, c) => s + (c.precio ?? 0), 0);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="field-label mb-0">
          Incluye ({valor.length}) · suma de referencia {money(suma)}
        </p>
        <Popover open={abierto} onOpenChange={setAbierto}>
          <PopoverTrigger asChild>
            <Button size="sm" variant="outline"><Plus className="h-3.5 w-3.5" /> Agregar estudio</Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 p-0" align="end">
            <Command>
              <CommandInput placeholder="Buscar estudio…" />
              <CommandList>
                <CommandEmpty>Sin resultados.</CommandEmpty>
                {elegibles.map((s) => (
                  <CommandItem key={s.id} value={`${s.nombre} ${s.id}`} onSelect={() => onCambiar([...valor, { id: s.id, nombre: s.nombre, precio: s.precio }])}>
                    <span className="flex-1">{s.nombre}</span>
                    <span className="text-xs text-muted-foreground">{s.tipo === "perfil" ? "perfil" : money(s.precio)}</span>
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      {valor.length === 0 ? (
        <p className="text-sm text-muted-foreground">Agrega los estudios que forman este perfil.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {valor.map((c) => (
            <li key={c.id} className="flex items-center justify-between px-3 py-1.5 text-sm">
              <span>{c.nombre}</span>
              <span className="flex items-center gap-2 text-muted-foreground">
                {money(c.precio)}
                <button onClick={() => onCambiar(valor.filter((x) => x.id !== c.id))} aria-label={`Quitar ${c.nombre}`} className="hover:text-danger">
                  <X className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Campo({ label, ayuda, className, children }: { label: string; ayuda?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Label className="field-label">{label}</Label>
      {children}
      {ayuda && <p className="mt-0.5 text-xs text-muted-foreground">{ayuda}</p>}
    </div>
  );
}
