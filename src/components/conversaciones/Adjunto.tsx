import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import { AlertTriangle, FileText, Loader2 } from "lucide-react";
import { archivoDeAdjunto, type Adjunto } from "@/lib/blancarte";
import { cn } from "@/lib/utils";

// Leyendas que se guardan en lugar del archivo (web: LiveChat orderMsg; WhatsApp: routes/bird.js).
// Si el mensaje trae el archivo, no hace falta mostrarlas.
const LEYENDAS = [
  "📎 Subí la foto de mi orden médica.",
  "📎 I uploaded a photo of my doctor's order.",
  "[El paciente envió por WhatsApp la foto o el PDF de su orden médica]",
  "[Envió una imagen o un archivo por WhatsApp]",
];

/** Texto del mensaje sin las leyendas de archivo (solo si el archivo se muestra). */
export function textoSinLeyendas(texto: string, adjuntos: Adjunto[] | undefined): string {
  if (!adjuntos?.length) return texto;
  return texto
    .split("\n")
    .filter((l) => !LEYENDAS.includes(l.trim()))
    .join("\n")
    .trim();
}

type Estado =
  | { cargando: true }
  | { cargando: false; url: string; mime: string }
  | { cargando: false; error: string };

const titulo = (a: Adjunto, mime?: string) =>
  a.tipo === "resultado"
    ? `Resultados-${a.folio}.pdf`
    : a.tipo === "orden"
      ? mime === "application/pdf"
        ? "Orden médica (PDF)"
        : "Orden médica"
      : mime === "application/pdf"
        ? "Archivo PDF"
        : "Imagen";

/**
 * Foto o PDF de un mensaje. Las rutas piden el Bearer del panel: se descarga como blob
 * y se muestra con un object URL (se libera al desmontar). Los archivos se borran a los 90 días.
 */
export function AdjuntoChat({ a, enBurbujaOscura }: { a: Adjunto; enBurbujaOscura?: boolean }) {
  const [estado, setEstado] = useState<Estado>({ cargando: true });

  useEffect(() => {
    let vivo = true;
    let creada: string | null = null;
    setEstado({ cargando: true });
    archivoDeAdjunto(a)
      .then((b) => {
        if (!vivo) return;
        creada = URL.createObjectURL(b);
        setEstado({ cargando: false, url: creada, mime: b.type });
      })
      .catch((err) => {
        if (!vivo) return;
        const borrado = err instanceof AxiosError && err.response?.status === 404;
        setEstado({ cargando: false, error: borrado ? "El archivo ya se borró (90 días)." : "No se pudo cargar el archivo." });
      });
    return () => {
      vivo = false;
      if (creada) URL.revokeObjectURL(creada);
    };
    // El adjunto se identifica por tipo + id; el objeto cambia en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.tipo, a.id]);

  const noEnviado = a.tipo === "resultado" && a.error;
  const caja = cn(
    "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm",
    enBurbujaOscura ? "border-white/30 bg-white/10" : "bg-background",
  );

  if (estado.cargando) {
    return (
      <div className={caja}>
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Cargando {titulo(a).toLowerCase()}…</span>
      </div>
    );
  }

  if ("error" in estado) {
    return (
      <div className={caja}>
        <FileText className="h-4 w-4 shrink-0 opacity-70" />
        <span>
          {titulo(a)} · <span className="opacity-80">{estado.error}</span>
        </span>
      </div>
    );
  }

  const aviso = noEnviado && (
    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
      <AlertTriangle className="h-3 w-3" /> No se pudo enviar por WhatsApp.
    </p>
  );

  if (estado.mime.startsWith("image/")) {
    return (
      <div>
        <a href={estado.url} target="_blank" rel="noopener noreferrer" title="Abrir en grande">
          <img src={estado.url} alt={titulo(a)} className="max-h-72 max-w-full rounded-lg border bg-white object-contain" />
        </a>
        {aviso}
      </div>
    );
  }

  return (
    <div>
      <a href={estado.url} target="_blank" rel="noopener noreferrer" className={cn(caja, "hover:underline")} title="Abrir PDF">
        <FileText className="h-5 w-5 shrink-0" />
        <span className="min-w-0">
          <span className="block truncate font-medium">{titulo(a, estado.mime)}</span>
          <span className="block text-xs opacity-80">Abrir PDF</span>
        </span>
      </a>
      {aviso}
    </div>
  );
}
