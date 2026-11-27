import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ─── Fechas ──────────────────────────────────────────────────────────────────
// Todo el CRM muestra fechas en formato mexicano (dd/mm/yyyy) y en hora de
// Tijuana. La API manda DATETIME como ISO en UTC y DATE como 'YYYY-MM-DD'.
// Una fecha sin hora (DATE) es un día de calendario: se reacomoda tal cual,
// sin conversión de zona, para que no se corra un día.

const TZ = "America/Tijuana";
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z)?$/;

type DateInput = string | Date | null | undefined;

function toDate(v: DateInput): Date | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dateOnlyParts(v: DateInput): [string, string, string] | null {
  if (typeof v !== "string") return null;
  const m = v.match(DATE_ONLY);
  return m ? [m[1], m[2], m[3]] : null;
}

const DATE_FMT = new Intl.DateTimeFormat("es-MX", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});
const DATETIME_FMT = new Intl.DateTimeFormat("es-MX", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const TIME_FMT = new Intl.DateTimeFormat("es-MX", {
  timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false,
});
const ISO_DAY_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });

/** dd/mm/yyyy. DATE → tal cual; DATETIME → día en Tijuana. */
export function formatDate(v: DateInput, empty = "—"): string {
  const parts = dateOnlyParts(v);
  if (parts) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  const d = toDate(v);
  return d ? DATE_FMT.format(d) : empty;
}

/** dd/mm/yyyy HH:mm en hora de Tijuana. */
export function formatDateTime(v: DateInput, empty = "—"): string {
  if (dateOnlyParts(v)) return formatDate(v, empty);
  const d = toDate(v);
  return d ? DATETIME_FMT.format(d).replace(",", "") : empty;
}

/** HH:mm en hora de Tijuana. Acepta también 'HH:mm[:ss]' (columna TIME). */
export function formatTime(v: DateInput, empty = "—"): string {
  if (typeof v === "string" && /^\d{2}:\d{2}/.test(v)) return v.slice(0, 5);
  const d = toDate(v);
  return d ? TIME_FMT.format(d) : empty;
}

/** "26 DE OCTUBRE DE 2026" (encabezado del PDF de cotización). */
export function formatDateLong(v: DateInput): string {
  const day = toISODate(v);
  if (!day) return "";
  const [y, m, d] = day.split("-").map(Number);
  const txt = new Intl.DateTimeFormat("es-MX", {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return txt.toUpperCase();
}

/** 'YYYY-MM-DD' del día (en Tijuana) para inputs type=date y comparaciones. */
export function toISODate(v: DateInput): string {
  const parts = dateOnlyParts(v);
  if (parts) return parts.join("-");
  const d = toDate(v);
  return d ? ISO_DAY_FMT.format(d) : "";
}

/** Hoy en Tijuana como 'YYYY-MM-DD'. */
export function todayISO(): string {
  return ISO_DAY_FMT.format(new Date());
}

/** Suma días a un 'YYYY-MM-DD'. */
export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** true si la fecha (DATE) ya pasó respecto a hoy en Tijuana. */
export function isPastDate(v: DateInput): boolean {
  const day = toISODate(v);
  return !!day && day < todayISO();
}

/** "hace 5 min", "hace 3 h", "ayer"… o la fecha si es más vieja. */
export function formatRelative(v: DateInput): string {
  const d = toDate(v);
  if (!d) return "";
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "justo ahora";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return "ayer";
  if (diff < 7 * 86400) return `hace ${Math.floor(diff / 86400)} días`;
  return formatDate(d);
}

const TITLE_CONNECTORS = new Set([
  "de", "del", "a", "al", "la", "las", "el", "los", "y", "e", "o", "u",
  "en", "con", "por", "para", "sin", "sobre",
]);
const TITLE_UPPER = new Set(["sa", "cv", "rl", "sapi", "sab", "sc", "srl", "sas"]);

// Display-only Title Case for manually captured names: "CONSTRUCTORA DEL NORTE SA DE CV"
// → "Constructora del Norte SA de CV". Words containing digits are kept as typed.
export function titleCase(s: string | null | undefined): string {
  if (!s) return s ?? "";
  return s
    .trim()
    .split(/\s+/)
    .map((word, i) => {
      const core = word.replace(/[^\p{L}\p{N}]/gu, "").toLocaleLowerCase("es-MX");
      if (/\d/.test(word)) return word;
      if (TITLE_UPPER.has(core)) return word.toLocaleUpperCase("es-MX");
      const lower = word.toLocaleLowerCase("es-MX");
      if (i > 0 && TITLE_CONNECTORS.has(core)) return lower;
      return lower.replace(/(^|[-/("'.])(\p{L})/gu, (_, p: string, c: string) => p + c.toLocaleUpperCase("es-MX"));
    })
    .join(" ");
}

// Montos y cantidades always render with exactly two decimals: 780000 → "780,000.00".
export function formatNumber(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === "") return "—";
  const num = Number(n);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
}

export function formatMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) return "";
  const [int, ...dec] = cleaned.split(".");
  const formatted = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return dec.length > 0 ? `${formatted}.${dec[0].slice(0, 2)}` : formatted;
}

// On blur: "780,000" / "780,000.5" → "780,000.00" / "780,000.50".
export function padMoneyInput(raw: string): string {
  const v = formatMoneyInput(raw);
  if (!v) return "";
  const [int, dec = ""] = v.split(".");
  return `${int || "0"}.${dec.padEnd(2, "0")}`;
}
