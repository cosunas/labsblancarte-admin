// "Actualizar estudios": vuelve a traer de Devellab la lista Público General (una
// llamada) y republica servicios, perfiles y el sitio. Solo rol admin.
// Devellab pide sincronizar pocas veces al día: el API impone una espera entre corridas.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { catalogoApi, money, type CambioCatalogo, type ResultadoCatalogoDevellab } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });

function hace(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) + ` ${hora(iso)}`;
}

export function ActualizarDevellab() {
  const qc = useQueryClient();
  const [confirmar, setConfirmar] = useState(false);
  const [corriendo, setCorriendo] = useState(false);
  const [resultado, setResultado] = useState<ResultadoCatalogoDevellab | null>(null);
  const { data: estado } = useQuery({ queryKey: ["devellab-catalogo"], queryFn: catalogoApi.estadoDevellab, refetchInterval: 60_000 });

  const bloqueado = !!estado?.siguiente_permitida || !!estado?.en_curso || corriendo;
  const motivo = estado?.en_curso
    ? "Se está actualizando en este momento."
    : estado?.siguiente_permitida
      ? `Devellab pide sincronizar máximo 4 veces al día. Disponible a las ${hora(estado.siguiente_permitida)}.`
      : "Trae de Devellab los estudios, perfiles y precios de Público General.";

  const actualizar = async () => {
    setConfirmar(false);
    setCorriendo(true);
    try {
      const r = await catalogoApi.actualizarDevellab();
      setResultado(r);
      qc.invalidateQueries({ queryKey: ["servicios"] });
      qc.invalidateQueries({ queryKey: ["categorias"] });
    } catch (err) {
      toast.error(errorDe(err));
    } finally {
      setCorriendo(false);
      qc.invalidateQueries({ queryKey: ["devellab-catalogo"] });
    }
  };

  const ultima = estado?.ultima;
  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="outline" onClick={() => setConfirmar(true)} disabled={bloqueado} title={motivo}>
        {corriendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        {corriendo ? "Descargando de Devellab…" : "Actualizar estudios"}
      </Button>
      <p className="text-xs text-muted-foreground">
        {ultima?.fin
          ? ultima.ok
            ? `Última actualización: ${hace(ultima.fin)}${ultima.simulada ? " (simulada)" : ""}`
            : `Último intento falló ${hace(ultima.fin)}`
          : estado
            ? "Sin actualizaciones registradas"
            : " "}
        {estado?.siguiente_permitida && ` · siguiente a las ${hora(estado.siguiente_permitida)}`}
        {estado?.simulada && " · modo simulado (sin Devellab)"}
      </p>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Actualizar estudios desde Devellab?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  Se descarga el catálogo de Público General y se vuelven a publicar todos los estudios y perfiles en el chat, las citas y el sitio.
                </p>
                <p className="font-medium text-foreground">
                  Devellab manda en todos los campos: los cambios hechos aquí a mano (nombres, descripciones, populares, estudios desactivados) se reemplazan.
                </p>
                <p>Después habrá que esperar {estado?.espera_horas ?? 3} h para volver a actualizar.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={actualizar}>Actualizar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!resultado} onOpenChange={(o) => !o && setResultado(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          {resultado && <Resumen r={resultado} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Lista({ titulo, items, fmt }: { titulo: string; items: CambioCatalogo[]; fmt: (c: CambioCatalogo) => string }) {
  if (!items.length) return null;
  const MAX = 20;
  return (
    <section className="space-y-1">
      <h3 className="text-sm font-semibold">
        {titulo} ({items.length})
      </h3>
      <ul className="space-y-0.5 text-sm">
        {items.slice(0, MAX).map((c) => (
          <li key={c.id} className="flex justify-between gap-4">
            <span className="truncate">{c.nombre}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{fmt(c)}</span>
          </li>
        ))}
      </ul>
      {items.length > MAX && <p className="text-xs text-muted-foreground">y {items.length - MAX} más</p>}
    </section>
  );
}

function Resumen({ r }: { r: ResultadoCatalogoDevellab }) {
  const { resumen: s } = r;
  const sinCambios = !s.nuevos.length && !s.quitados.length && !s.cambios_precio.length;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Estudios actualizados{r.simulada ? " (simulado)" : ""}</DialogTitle>
        <DialogDescription>
          {s.estudios} estudios publicados · {s.con_precio} con precio · {s.perfiles} perfiles
          {r.descarga.bajas > 0 && ` · ${r.descarga.bajas} dados de baja en Devellab`}
          {s.marcados != null && ` · se refrescaron ${s.refrescados} (marcados y nuevos); ${s.congelados} sin marcar quedaron igual`}
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        {sinCambios && <p className="text-sm">Sin cambios en estudios ni precios respecto a lo publicado.</p>}
        {s.marcados != null && s.nuevos.length > 0 && <p className="text-sm text-muted-foreground">Los nuevos entran sin marcar: márcalos en la tabla para ofrecerlos.</p>}
        <Lista titulo="Nuevos" items={s.nuevos} fmt={(c) => money(c.precio ?? null)} />
        <Lista titulo="Cambios de precio" items={s.cambios_precio} fmt={(c) => `${money(c.antes ?? null)} → ${money(c.despues ?? null)}`} />
        <Lista titulo="Quitados" items={s.quitados} fmt={(c) => money(c.precio ?? null)} />
        <p className={r.sitio.estado === "ok" ? "text-sm text-muted-foreground" : "rounded bg-warning-soft p-2 text-sm text-warning-foreground"}>
          {r.sitio.estado === "ok" ? "Chat y citas: al día. " : "Chat y citas: al día. Sitio: "}
          {r.sitio.detalle}
        </p>
      </div>
    </>
  );
}
