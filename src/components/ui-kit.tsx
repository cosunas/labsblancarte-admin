// Piezas de página compartidas, iguales a las de asset-admin (components/brain/fields.tsx).
import { useState, type ReactNode } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { errorDe } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1 text-3xl font-extrabold uppercase leading-none text-brand-ink sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Section({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card p-4 shadow-sm sm:p-5", className)}>
      <h2 className="text-lg font-bold uppercase text-brand-ink">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** Contenedor de tablas y listas: tarjeta blanca con borde y sombra suave. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border bg-card shadow-sm", className)}>{children}</div>;
}

export function LoadingState() {
  return (
    <div className="flex items-center justify-center rounded-xl border bg-card py-16 shadow-sm">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center text-sm text-muted-foreground">{children}</div>;
}

export function ErrorState({ error }: { error: unknown }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-danger-soft px-4 py-3 text-sm text-destructive">
      <AlertTriangle className="h-4 w-4 shrink-0" />
      {errorDe(error, "No se pudo cargar")}
    </div>
  );
}

export function Pill({ children, tono = "muted" }: { children: ReactNode; tono?: "muted" | "primary" | "success" | "warning" | "danger" | "accent" }) {
  const clases = {
    muted: "bg-muted text-muted-foreground",
    primary: "bg-primary/10 text-primary",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning-foreground",
    danger: "bg-danger-soft text-destructive",
    accent: "bg-brand-accent/15 text-brand-ink",
  }[tono];
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", clases)}>{children}</span>;
}

/**
 * Botón de basura con confirmación. `onConfirmar` puede lanzar: el error se muestra en el diálogo.
 * `variante="boton"` muestra un botón con texto en vez del ícono.
 */
export function BorrarConConfirmacion({
  titulo,
  descripcion,
  onConfirmar,
  etiqueta = "Eliminar",
  variante = "icono",
  className,
}: {
  titulo: string;
  descripcion: ReactNode;
  onConfirmar: () => Promise<unknown>;
  etiqueta?: string;
  variante?: "icono" | "boton";
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState("");

  const confirmar = async () => {
    setBorrando(true);
    setError("");
    try {
      await onConfirmar();
      setAbierto(false);
    } catch (err) {
      setError(errorDe(err, "No se pudo eliminar"));
    } finally {
      setBorrando(false);
    }
  };

  return (
    <>
      {variante === "icono" ? (
        <Button
          variant="ghost"
          size="icon"
          className={cn("h-8 w-8 text-muted-foreground hover:text-destructive", className)}
          aria-label={etiqueta}
          title={etiqueta}
          onClick={(e) => {
            e.stopPropagation();
            setAbierto(true);
          }}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ) : (
        <Button variant="outline" size="sm" className={cn("text-destructive hover:bg-danger-soft hover:text-destructive", className)} onClick={() => setAbierto(true)}>
          <Trash2 className="h-4 w-4" /> {etiqueta}
        </Button>
      )}
      <AlertDialog open={abierto} onOpenChange={(o) => !borrando && setAbierto(o)}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{titulo}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">{descripcion}</div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={borrando}>Cancelar</AlertDialogCancel>
            <Button variant="destructive" disabled={borrando} onClick={confirmar}>
              {borrando && <Loader2 className="h-4 w-4 animate-spin" />} Eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
