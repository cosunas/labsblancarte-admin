import { baseURL, getToken, refrescar } from "@/lib/api";

/**
 * Un WebSocket para todo el panel (`/ws/panel` en blancarte-api, lib/livechat.js),
 * adaptado de Licon. Se autentica con el token de sesión, se suscribe a las
 * conversaciones abiertas y reconecta con espera creciente. Además recibe
 * `actividad` de todas las conversaciones (para refrescar la lista).
 */

export interface EventoPanel {
  evento: "mensaje" | "control" | "actividad" | string;
  conversacion: string;
  datos: unknown;
}

type Oyente = (e: EventoPanel) => void;
type OyenteConexion = (conectado: boolean) => void;

const ESPERA_INICIAL_MS = 1000;
const ESPERA_MAX_MS = 30_000;
const CIERRE_MS = 10_000;
const SIN_AUTH = 4001;
const ACTIVIDAD = "*";

const oyentes = new Map<string, Set<Oyente>>();
const oyentesConexion = new Set<OyenteConexion>();
let socket: WebSocket | null = null;
let listo = false;
let espera = ESPERA_INICIAL_MS;
let reintento: ReturnType<typeof setTimeout> | undefined;
let cierre: ReturnType<typeof setTimeout> | undefined;
let renovarToken = false;

const urlPanel = () => `${baseURL.replace(/^http/, "ws")}/ws/panel`;
const conversaciones = () => [...oyentes.keys()].filter((k) => k !== ACTIVIDAD);

function marcarListo(valor: boolean) {
  if (listo === valor) return;
  listo = valor;
  for (const fn of oyentesConexion) fn(valor);
}

function enviar(ws: WebSocket, tipo: "suscribir" | "desuscribir", ids: string[]) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ tipo, conversaciones: ids }));
}

async function conectar() {
  clearTimeout(reintento);
  if (socket || !oyentes.size) return;
  // El access token dura poco: si el servidor lo rechazó (4001) se renueva antes de reintentar.
  const token = renovarToken || !getToken() ? (await refrescar())?.token : getToken();
  renovarToken = false;
  if (!token) return; // sin sesión: las llamadas REST llevan al login
  if (socket || !oyentes.size) return;

  const ws = new WebSocket(urlPanel());
  socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({ tipo: "auth", token }));
  ws.onmessage = (m) => {
    let e: EventoPanel;
    try {
      e = JSON.parse(m.data);
    } catch {
      return;
    }
    if (e.evento === "auth") {
      enviar(ws, "suscribir", conversaciones());
    } else if (e.evento === "listo") {
      espera = ESPERA_INICIAL_MS;
      marcarListo(true);
    } else if (e.evento === "actividad") {
      for (const fn of oyentes.get(ACTIVIDAD) ?? []) fn(e);
    } else if (e.conversacion) {
      for (const fn of oyentes.get(e.conversacion) ?? []) fn(e);
    }
  };
  ws.onclose = (ev) => {
    if (socket === ws) socket = null;
    marcarListo(false);
    if (!oyentes.size) return;
    renovarToken = ev.code === SIN_AUTH;
    reintento = setTimeout(() => void conectar(), espera);
    espera = Math.min(espera * 2, ESPERA_MAX_MS);
  };
}

function escuchar(clave: string, fn: Oyente, onConexion?: OyenteConexion): () => void {
  clearTimeout(cierre);
  let set = oyentes.get(clave);
  const nuevo = !set;
  if (!set) oyentes.set(clave, (set = new Set()));
  set.add(fn);
  if (onConexion) {
    oyentesConexion.add(onConexion);
    onConexion(listo);
  }
  if (!socket) void conectar();
  else if (nuevo && listo && clave !== ACTIVIDAD) enviar(socket, "suscribir", [clave]);

  return () => {
    set!.delete(fn);
    if (!set!.size) {
      oyentes.delete(clave);
      if (socket && listo && clave !== ACTIVIDAD) enviar(socket, "desuscribir", [clave]);
    }
    if (onConexion) oyentesConexion.delete(onConexion);
    if (!oyentes.size) {
      cierre = setTimeout(() => {
        if (oyentes.size) return;
        clearTimeout(reintento);
        socket?.close(1000);
        socket = null;
        marcarListo(false);
      }, CIERRE_MS);
    }
  };
}

/** Eventos `mensaje` y `control` de una conversación. */
export const escucharConversacion = (id: string, fn: Oyente, onConexion?: OyenteConexion) => escuchar(id, fn, onConexion);

/** Eventos `actividad` de todas las conversaciones. */
export const escucharActividad = (fn: Oyente, onConexion?: OyenteConexion) => escuchar(ACTIVIDAD, fn, onConexion);
