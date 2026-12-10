import { useEffect, useState } from "react";
import { CalendarCheck, FileImage } from "lucide-react";
import { Pill } from "@/components/ui-kit";
import { formatDateTime } from "@/lib/utils";

type ConNombre = { nombre: string | null; perfil_nombre?: string | null; visitor_id: string };

/** Paciente, si no el nombre de perfil de WhatsApp, si no "Visitante …". */
export const tituloConversacion = (c: ConNombre) => c.nombre || c.perfil_nombre || `Visitante ${c.visitor_id.slice(0, 8)}`;

/** Nombre de WhatsApp aparte, cuando el título es el del paciente y no coincide. */
export const nombreWhatsApp = (c: ConNombre) =>
  c.perfil_nombre && c.nombre && c.perfil_nombre.trim().toLowerCase() !== c.nombre.trim().toLowerCase() ? c.perfil_nombre : null;

/** Quita las marcas internas `[[...]]` que deja el agente en sus textos. */
export const sinMarcas = (t: string | null | undefined) => (t ?? "").replace(/\[\[[^\]]*\]\]/g, "").trim();

// ─── Ventana de 24 h de WhatsApp ─────────────────────────────────────────────
// WhatsApp solo deja mandar mensajes libres hasta 24 h después del último mensaje del cliente.

const HORA = 3_600_000;
export const VENTANA_MS = 24 * HORA;
/** Con menos de esto la ventana se marca en ámbar. */
export const POR_CERRAR_MS = 2 * HORA;

export type Ventana = { abierta: boolean; cierra: Date; restanteMs: number };

/** La más reciente de varias fechas (ISO) o null. */
export function masReciente(...fechas: (string | null | undefined)[]): string | null {
  let mejor: string | null = null;
  for (const f of fechas) if (f && (!mejor || new Date(f).getTime() > new Date(mejor).getTime())) mejor = f;
  return mejor;
}

export function ventanaWhatsApp(ultimoCliente: string | null | undefined, ahora: number): Ventana | null {
  if (!ultimoCliente) return null;
  const desde = new Date(ultimoCliente).getTime();
  if (Number.isNaN(desde)) return null;
  const cierra = new Date(desde + VENTANA_MS);
  const restanteMs = cierra.getTime() - ahora;
  return { abierta: restanteMs > 0, cierra, restanteMs };
}

/** "5 h 20 min", "12 min", "menos de 1 min". */
export function textoRestante(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "menos de 1 min";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Hora actual que se renueva cada `cada` ms (cuentas regresivas). */
export function useAhora(cada = 30_000): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), cada);
    return () => clearInterval(t);
  }, [cada]);
  return ahora;
}

export function VentanaPill({ ventana }: { ventana: Ventana | null }) {
  if (!ventana) return null;
  if (!ventana.abierta) {
    return (
      <span title={`Cerró ${formatDateTime(ventana.cierra)}. Se reabre cuando el cliente vuelva a escribir.`}>
        <Pill>Ventana cerrada</Pill>
      </span>
    );
  }
  return (
    <span title={`La ventana de 24 h de WhatsApp cierra ${formatDateTime(ventana.cierra)}`}>
      <Pill tono={ventana.restanteMs < POR_CERRAR_MS ? "warning" : "success"}>Ventana · {textoRestante(ventana.restanteMs)}</Pill>
    </span>
  );
}

/** Etiquetas de la conversación: agendó cita y/o mandó foto de orden médica. */
export function EtiquetasPills({ c }: { c: { agendo?: boolean; orden_medica?: boolean } }) {
  return (
    <>
      {c.agendo && (
        <Pill tono="success">
          <CalendarCheck className="h-3 w-3" />
          Agendó
        </Pill>
      )}
      {c.orden_medica && (
        <Pill tono="primary">
          <FileImage className="h-3 w-3" />
          Orden médica
        </Pill>
      )}
    </>
  );
}
