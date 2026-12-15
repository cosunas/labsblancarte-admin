import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { conversacionesApi, type ConversacionFila, type NoLeidas } from "@/lib/blancarte";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { sonar, sonidoActivo, suscribirSonido, viendo } from "@/lib/aviso";

/** Totales de no leídos (misma consulta para la insignia y el aviso global). */
export const useNoLeidas = (activo = true) =>
  useQuery({
    queryKey: ["no-leidas"],
    queryFn: conversacionesApi.noLeidas,
    enabled: activo,
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
  });

/**
 * Al leer una conversación: sus no leídos a 0 en las listas en caché y se
 * restan de los totales, sin esperar al servidor (luego se confirma con la
 * consulta). Si la lista no está en caché, el total se refresca del servidor.
 */
export function quitarNoLeidos(qc: QueryClient, id: string) {
  let n = 0;
  for (const [, lista] of qc.getQueriesData<ConversacionFila[]>({ queryKey: ["conversaciones"] })) {
    const fila = lista?.find((c) => c.unique_id === id);
    if (fila?.no_leidos) n = Math.max(n, fila.no_leidos);
  }
  qc.setQueriesData<ConversacionFila[]>({ queryKey: ["conversaciones"] }, (lista) =>
    lista?.map((c) => (c.unique_id === id && c.no_leidos ? { ...c, no_leidos: 0 } : c)),
  );
  if (n > 0)
    qc.setQueryData<NoLeidas>(["no-leidas"], (t) =>
      t ? { conversaciones: Math.max(0, t.conversaciones - 1), mensajes: Math.max(0, t.mensajes - n) } : t,
    );
}

export const useSonido =() => useSyncExternalStore(suscribirSonido, sonidoActivo);

const TIPOS = new Set(["mensaje", "nueva", "leido", "borrada"]);
const PARPADEO_MS = 1500;
const TITULO_NUEVO = "💬 Nuevo mensaje";

/**
 * Se monta una vez (AppLayout). Escucha la actividad de todo el panel:
 * mensaje del paciente → timbre (salvo que esa conversación esté abierta y a la
 * vista); mantiene "(N) …" en el título, un punto rojo en el favicon y, si la
 * pestaña está en segundo plano, hace parpadear el título hasta que vuelvan.
 */
export function useAvisosNoLeidos(activo = true) {
  const qc = useQueryClient();
  const { data } = useNoLeidas(activo);
  const total = data?.conversaciones ?? 0;
  const [parpadeo, setParpadeo] = useState(false);

  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  usePanelEventos(
    null,
    (e) => {
      const d = (e.datos ?? {}) as { tipo?: string; de?: string };
      if (!d.tipo || !TIPOS.has(d.tipo)) return;
      clearTimeout(espera.current);
      espera.current = setTimeout(() => qc.invalidateQueries({ queryKey: ["no-leidas"] }), 500);
      if (d.tipo === "mensaje" && d.de === "cliente" && !viendo(e.conversacion)) {
        sonar();
        if (document.visibilityState === "hidden") setParpadeo(true);
      }
    },
    () => void qc.invalidateQueries({ queryKey: ["no-leidas"] }),
    activo,
  );
  useEffect(() => () => clearTimeout(espera.current), []);

  // Se deja de parpadear al volver a la pestaña o a la ventana, o si ya no queda nada sin leer.
  useEffect(() => {
    const alVolver = () => document.visibilityState === "visible" && setParpadeo(false);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, []);
  useEffect(() => {
    if (total === 0) setParpadeo(false);
  }, [total]);

  // Título: "(N) Blancarte · Admin"; en segundo plano alterna con "💬 Nuevo mensaje".
  const base = useRef(document.title.replace(/^\(\d+\)\s*/, ""));
  useEffect(() => {
    const conCuenta = total > 0 ? `(${total}) ${base.current}` : base.current;
    document.title = conCuenta;
    if (!parpadeo) return;
    let alterno = false;
    const t = setInterval(() => {
      alterno = !alterno;
      document.title = alterno ? TITULO_NUEVO : conCuenta;
    }, PARPADEO_MS);
    return () => {
      clearInterval(t);
      document.title = conCuenta;
    };
  }, [total, parpadeo]);
  useEffect(() => () => void (document.title = base.current), []);

  // Favicon con punto rojo mientras haya no leídos.
  useEffect(() => {
    ponerFavicon(total > 0);
  }, [total]);
  useEffect(() => () => ponerFavicon(false), []);
}

// ─── Favicon ────────────────────────────────────────────────────────────────

let original: string | null = null;
let conPunto: string | null = null;

let quierePunto = false;

/** Cambia el ícono reemplazando el <link> (Chrome no siempre repinta si solo cambia el href). */
function cambiarIcono(href: string) {
  const viejos = document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']");
  original ??= viejos[0]?.href ?? "/favicon.ico";
  if (viejos.length === 1 && viejos[0].href === new URL(href, location.href).href) return;
  viejos.forEach((l) => l.remove());
  const l = document.createElement("link");
  l.rel = "icon";
  l.href = href;
  document.head.appendChild(l);
}

function ponerFavicon(punto: boolean) {
  quierePunto = punto;
  original ??= document.querySelector<HTMLLinkElement>("link[rel~='icon']")?.href ?? "/favicon.ico";
  if (!punto) {
    cambiarIcono(original);
    return;
  }
  if (conPunto) {
    cambiarIcono(conPunto);
    return;
  }
  const img = new Image();
  img.onload = () => {
    const tam = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = tam;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.drawImage(img, 0, 0, tam, tam);
    g.beginPath();
    g.arc(tam * 0.72, tam * 0.28, tam * 0.24, 0, Math.PI * 2);
    g.fillStyle = "#e5484d";
    g.fill();
    g.lineWidth = tam * 0.06;
    g.strokeStyle = "#ffffff";
    g.stroke();
    conPunto = canvas.toDataURL("image/png");
    // Puede que ya no haya no leídos cuando cargó la imagen.
    if (quierePunto) cambiarIcono(conPunto);
  };
  img.src = original;
}
