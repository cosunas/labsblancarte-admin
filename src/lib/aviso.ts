/**
 * Aviso de mensaje nuevo: un timbre corto hecho con Web Audio (sin archivo de
 * audio), la preferencia de silencio (localStorage) y cuál conversación está
 * abierta en pantalla (para no sonar por la que la persona ya está viendo).
 *
 * El navegador no deja sonar audio antes de la primera interacción con la
 * página: el AudioContext se crea/reanuda en el primer clic o tecla.
 */

const CLAVE = "blancarte:sonido";
const SEPARACION_MS = 2000; // varios mensajes seguidos = un solo timbre

let ctx: AudioContext | null = null;
let ultimo = 0;
let abierta: string | null = null;
const oyentes = new Set<() => void>();

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function desbloquear() {
  const c = audio();
  if (c?.state === "suspended") void c.resume();
  if (c?.state === "running") {
    window.removeEventListener("pointerdown", desbloquear);
    window.removeEventListener("keydown", desbloquear);
  }
}
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", desbloquear);
  window.addEventListener("keydown", desbloquear);
}

// ─── Preferencia de sonido ──────────────────────────────────────────────────

export function sonidoActivo(): boolean {
  try {
    return localStorage.getItem(CLAVE) !== "0";
  } catch {
    return true;
  }
}

export function ponerSonido(activo: boolean) {
  try {
    localStorage.setItem(CLAVE, activo ? "1" : "0");
  } catch {
    /* sin localStorage: solo esta sesión */
  }
  for (const fn of oyentes) fn();
  if (activo) sonar(true);
}

/** Para useSyncExternalStore. */
export function suscribirSonido(fn: () => void) {
  oyentes.add(fn);
  const alCambiar = (e: StorageEvent) => e.key === CLAVE && fn();
  window.addEventListener("storage", alCambiar);
  return () => {
    oyentes.delete(fn);
    window.removeEventListener("storage", alCambiar);
  };
}

// ─── Timbre ─────────────────────────────────────────────────────────────────

/** Dos notas suaves (Mi5 → La5). `forzar` ignora el silencio y la separación (prueba al activar). */
export function sonar(forzar = false) {
  if (!forzar && !sonidoActivo()) return;
  const ahora = Date.now();
  if (!forzar && ahora - ultimo < SEPARACION_MS) return;
  ultimo = ahora;
  const c = audio();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const t0 = c.currentTime + 0.01;
  const notas: [number, number][] = [
    [659.25, 0],
    [880, 0.14],
  ];
  for (const [freq, inicio] of notas) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0 + inicio);
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + inicio + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + inicio + 0.45);
    osc.connect(gain).connect(c.destination);
    osc.start(t0 + inicio);
    osc.stop(t0 + inicio + 0.5);
  }
}

// ─── Conversación abierta ───────────────────────────────────────────────────

export function ponerAbierta(id: string | null) {
  abierta = id;
}

/** La persona está viendo esta conversación ahora mismo (pestaña visible). */
export const viendo = (id: string) => abierta === id && document.visibilityState === "visible";
