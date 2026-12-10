import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { conversacionesApi } from "@/lib/blancarte";
import { usePanelEventos } from "@/hooks/usePanelEventos";
import { sonar, sonidoActivo, suscribirSonido, viendo } from "@/lib/aviso";

/** Totales de no leídos (misma consulta para la insignia y el aviso global). */
export const useNoLeidas = () =>
  useQuery({
    queryKey: ["no-leidas"],
    queryFn: conversacionesApi.noLeidas,
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
  });

export const useSonido = () => useSyncExternalStore(suscribirSonido, sonidoActivo);

const TIPOS = new Set(["mensaje", "nueva", "leido", "borrada"]);
const PARPADEO_MS = 1500;
const TITULO_NUEVO = "💬 Nuevo mensaje";

/**
 * Se monta una vez (AppLayout). Escucha la actividad de todo el panel:
 * mensaje del paciente → timbre (salvo que esa conversación esté abierta y a la
 * vista); mantiene "(N) …" en el título, un punto rojo en el favicon y, si la
 * pestaña está en segundo plano, hace parpadear el título hasta que vuelvan.
 */
export function useAvisosNoLeidos() {
  const qc = useQueryClient();
  const { data } = useNoLeidas();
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
  );
  useEffect(() => () => clearTimeout(espera.current), []);

  // Al volver a la pestaña se deja de parpadear.
  useEffect(() => {
    const alCambiar = () => document.visibilityState === "visible" && setParpadeo(false);
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, []);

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

function enlace(): HTMLLinkElement {
  let l = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
  if (!l) {
    l = document.createElement("link");
    l.rel = "icon";
    l.href = "/favicon.ico";
    document.head.appendChild(l);
  }
  return l;
}

function ponerFavicon(punto: boolean) {
  const l = enlace();
  original ??= l.href;
  l.dataset.punto = punto ? "1" : "0";
  if (!punto) {
    l.href = original;
    return;
  }
  if (conPunto) {
    l.href = conPunto;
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
    if (l.dataset.punto === "1") l.href = conPunto;
  };
  img.src = original;
}
