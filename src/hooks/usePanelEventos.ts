import { useEffect, useRef, useState } from "react";
import { escucharActividad, escucharConversacion, type EventoPanel } from "@/lib/ws";

/**
 * Eventos en vivo mientras el componente está montado. Con `conversacionId`
 * escucha esa conversación; con null, la actividad de todas. `onReconexion` se
 * llama cuando el socket vuelve tras una caída, para traer lo que llegó entre
 * tanto. Devuelve si está conectado.
 */
export function usePanelEventos(conversacionId: string | null, onEvento: (e: EventoPanel) => void, onReconexion?: () => void, activo = true): boolean {
  const [conectado, setConectado] = useState(false);
  const handlers = useRef({ onEvento, onReconexion });
  handlers.current = { onEvento, onReconexion };

  useEffect(() => {
    // Usuarios de sucursal: sin tiempo real (el API cierra su socket).
    if (!activo) return;
    let previo = false;
    const onConexion = (ok: boolean) => {
      setConectado(ok);
      if (ok && previo) handlers.current.onReconexion?.();
      if (ok) previo = true;
    };
    const fn = (e: EventoPanel) => handlers.current.onEvento(e);
    return conversacionId ? escucharConversacion(conversacionId, fn, onConexion) : escucharActividad(fn, onConexion);
  }, [conversacionId, activo]);

  return activo && conectado;
}
