import { api } from "@/lib/api";

// ─── Tipos (respuestas de blancarte-api /admin) ──────────────────────────────

export type Categoria = { id: string; nombre: string; nombre_en: string | null; orden: number; servicios: number };

export type Opcion = { clave: string; valores: string[] };

export type ServicioFila = {
  id: string;
  devellab_id: string | null;
  tipo: "estudio" | "perfil";
  categoria_id: string;
  categoria: string;
  nombre: string;
  nombre_en: string | null;
  muestra: string | null;
  tiempo_entrega_dias: number | null;
  precio: number | null;
  precio_referencia: number;
  preparacion: string | null; // indicaciones de Devellab tal cual
  revisado: number;
  popular: number;
  activo: number;
  seleccionado: number; // casilla de la tabla: solo lo marcado se ofrece (agente, cotizador, sitio)
  componentes: number;
  updated_at: string;
};

export type Servicio = Omit<ServicioFila, "categoria" | "componentes"> & {
  alias: string[] | null;
  descripcion: string | null;
  descripcion_en: string | null;
  preparacion: string | null;
  opciones: Opcion[] | null;
  fuente_catalogo: "docx" | "sitio";
  fuente_url: string | null;
  componentes: { id: string; nombre: string; tipo: string; precio: number | null }[];
  en_perfiles: { id: string; nombre: string }[];
};

export type ServicioCambios = Partial<{
  id: string;
  tipo: "estudio" | "perfil";
  categoria_id: string;
  nombre: string;
  nombre_en: string | null;
  alias: string[] | null;
  descripcion: string | null;
  descripcion_en: string | null;
  preparacion: string | null;
  muestra: string | null;
  tiempo_entrega_dias: number | null;
  precio: number | null;
  precio_referencia: boolean;
  opciones: Opcion[] | null;
  fuente_url: string | null;
  revisado: boolean;
  popular: boolean;
  activo: boolean;
  seleccionado: boolean;
  componentes: string[];
}>;

export type Sucursal = { id: string; nombre: string; es_matriz: number; domicilio: string; telefono: string; slot_min: number; capacidad_slot: number; activo: number; devellab_branch_id: number | null; citas_hasta: string | null; muestras_hasta: string | null };

export type EstadoCita = "pendiente" | "confirmada" | "cancelada" | "atendida" | "no_asistio";

/** Envío de la cita a Devellab (se manda el día de la cita, ver blancarte-api/lib/devellab-ordenes.js). */
export type EstadoDevellab = "no_aplica" | "pendiente" | "enviando" | "enviada" | "error" | "vencida" | "revisar";
export type EstadoPagoDevellab = "pendiente" | "aplicado" | "revisar" | "cancelado";

/** Pago en línea de la cita con Mercado Pago (opcional; ver blancarte-api/lib/pagos.js). */
export type EstadoPago = "sin_pago" | "en_proceso" | "pagado" | "rechazado" | "cancelado" | "reembolsado" | "contracargo";

export type Cita = {
  folio: string;
  estado: EstadoCita;
  fecha: string;
  hora: string;
  sucursal_id: string;
  sucursal: string;
  slot_min: number;
  lead_id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  empresa: string | null;
  fecha_nacimiento: string | null;
  tiene_orden_medica: number;
  /** Orden médica subida por el chat (ordenesApi). */
  orden_medica_id: string | null;
  /** Estudios de la orden que el paciente confirmó y no están en el catálogo en línea: el laboratorio confirma precio. */
  estudios_por_confirmar: string[] | null;
  notas: string | null;
  canal: string;
  cotizacion_folio: string | null;
  conversacion_id: string | null;
  /** El panel puede abrir la conversación (usuario de sucursal: solo hasta 1 h después de la cita). */
  conversacion_visible?: boolean;
  created_at: string;
  paciente_nombre: string | null;
  paciente_apellidos: string | null;
  paciente_sexo: "M" | "F" | null;
  devellab_estado: EstadoDevellab;
  devellab_intentos: number;
  devellab_error: string | null;
  devellab_patient_id: number | null;
  devellab_order_id: number | null;
  devellab_enviada_at: string | null;
  /** Pago en línea aplicado a la orden de Devellab (ApplyPayment); null = aún no aplica. */
  devellab_pago_estado: EstadoPagoDevellab | null;
  devellab_payment_id: number | null;
  devellab_pago_at: string | null;
  devellab_pago_error: string | null;
  pago_estado: EstadoPago;
  pago_monto_mxn: number | string | null;
  mp_payment_id: number | null;
  mp_status_detail: string | null;
  metodo_pago: string | null;
  ticket_url: string | null;
  pagado_at: string | null;
  // Quien pagó en línea (titular de la tarjeta), capturado en /es/pagar. Para validar con el cliente o su banco.
  pagador_nombre: string | null;
  pagador_apellidos: string | null;
  pagador_email: string | null;
  pagador_telefono: string | null;
  pagador_cp: string | null;
  pagador_calle: string | null;
  pagador_numero: string | null;
  pagador_colonia: string | null;
  pagador_ciudad: string | null;
  pagador_estado: string | null;
  estudios: { servicio_id: string; nombre: string; opcion: string | null; precio: number | null }[];
};

export type PacienteFila = {
  id: number;
  nombre: string;
  telefono: string;
  email: string | null;
  empresa: string | null;
  requiere_factura: number;
  canal: string;
  created_at: string;
  citas: number;
  fecha_nacimiento: string | null;
  ultima_cita: string | null;
  proxima_cita: string | null;
};

export type PacienteDetalle = {
  paciente: {
    id: number; nombre: string; telefono: string; email: string | null; empresa: string | null; requiere_factura: number; canal: string; visitor_id: string | null; created_at: string;
    paciente_nombre: string | null; paciente_apellidos: string | null; paciente_sexo: "M" | "F" | null; fecha_nacimiento: string | null; devellab_patient_id: number | null;
  };
  citas: { folio: string; estado: EstadoCita; fecha: string; hora: string; sucursal: string; canal: string; notas: string | null; estudios: string | null; devellab_estado: EstadoDevellab; devellab_order_id: number | null }[];
  cotizaciones: { folio: string; estado: string; subtotal: number; con_pendientes: number; vigencia: string; created_at: string }[];
  conversaciones: { unique_id: string; canal: string; created_at: string; updated_at: string; mensajes: number }[];
};

export type Canal = "livechat" | "whatsapp";

export type ConversacionFila = {
  unique_id: string;
  visitor_id: string;
  canal: Canal;
  idioma: string;
  cerrada: number;
  costo_usd: number;
  created_at: string;
  updated_at: string;
  bot_pausado: boolean;
  pausado_hasta: string | null;
  pausado_por: string | null;
  paciente_id: number | null;
  nombre: string | null;
  /** Solo WhatsApp: nombre de perfil del contacto (migración 022). */
  perfil_nombre: string | null;
  telefono: string | null;
  preguntas: number;
  ultimo_texto: string | null;
  ultimo_role: "user" | "assistant" | null;
  /** Solo WhatsApp: último mensaje del contacto (la ventana de 24 h cierra 24 h después). */
  ultimo_cliente_at: string | null;
  /** Mensajes del paciente sin leer (marca compartida por el equipo). */
  no_leidos: number;
  /** El asistente pidió un asesor (migración 026): borde rojo y hasta arriba hasta que se quite con el botón. */
  soporte: boolean;
  soporte_desde: string | null;
} & Etiquetas;

/** Etiquetas de la conversación: agendó una cita (no cancelada) y/o mandó foto de orden médica. */
export type Etiquetas = { agendo: boolean; orden_medica: boolean };

export type NoLeidas = { conversaciones: number; mensajes: number };

/** Resultado de mandar por Bird un mensaje de asesor (solo conversaciones de WhatsApp). */
export type EnvioWhatsApp = { enviado?: boolean; error?: string; nota?: string | null; errorNota?: string };

export type Control = {
  bot_pausado: boolean;
  pausado_hasta: string | null;
  pausado_por: string | null;
  pausado_en: string | null;
  /** Necesita soporte humano (el bot sigue activo). */
  soporte: boolean;
  soporte_desde: string | null;
  soporte_quitado_por: string | null;
  soporte_quitado_en: string | null;
};

/**
 * Archivo que acompaña un mensaje (chat_mensajes.adjuntos, migración 017):
 * la orden médica que subió el paciente, el PDF de resultados que le mandó el bot
 * (error = WhatsApp no lo aceptó) o la imagen/PDF que mandó con el bot en pausa.
 */
export type Adjunto =
  | { tipo: "orden"; id: string }
  | { tipo: "resultado"; id: number; folio: string; error?: boolean }
  | { tipo: "archivo"; id: string };

export type Mensaje = {
  id: number;
  role: "user" | "assistant";
  /** nota: pendientes para el equipo cuando se pidió soporte humano (solo el panel la ve). */
  tipo: "pregunta" | "respuesta" | "pausado" | "nota";
  texto: string | null;
  adjuntos?: Adjunto[];
  pagina: string | null;
  autor_nombre: string | null;
  de: "cliente" | "bot" | "asesor" | "nota";
  created_at: string;
};

export type ConversacionDetalle = {
  conversacion: { unique_id: string; visitor_id: string; canal: Canal; idioma: string; cerrada: number; costo_usd: number; created_at: string; updated_at: string; paciente_id: number | null; nombre: string | null; perfil_nombre: string | null; telefono: string | null; email: string | null; ultimo_cliente_at: string | null } & Etiquetas;
  control: Control;
  mensajes: Mensaje[];
};

// ─── Llamadas ────────────────────────────────────────────────────────────────

const limpio = (p: Record<string, string | undefined>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ""));

export const catalogoApi = {
  categorias: () => api.get<{ categorias: Categoria[] }>("/categorias").then((r) => r.data.categorias),
  servicios: (f: { q?: string; categoria?: string; tipo?: string; activo?: string; sin_precio?: string; seleccionado?: string; orden?: "alfabetico" } = {}) =>
    api.get<{ servicios: ServicioFila[] }>("/servicios", { params: limpio(f) }).then((r) => r.data.servicios),
  servicio: (id: string) => api.get<{ servicio: Servicio }>(`/servicios/${encodeURIComponent(id)}`).then((r) => r.data.servicio),
  crear: (d: ServicioCambios) => api.post("/servicios", d),
  actualizar: (id: string, d: ServicioCambios) => api.patch(`/servicios/${encodeURIComponent(id)}`, d),
  estadoDevellab: () => api.get<EstadoCatalogoDevellab>("/devellab/catalogo").then((r) => r.data),
  // Una llamada a Devellab + publicar + avisar al sitio: puede tardar (~30 s con la red lenta).
  actualizarDevellab: () =>
    api.post<ResultadoCatalogoDevellab>("/devellab/catalogo/actualizar", null, { timeout: 120_000 }).then((r) => r.data),
};

export type EstadoCatalogoDevellab = {
  ultima: { inicio: string; fin: string | null; ok: boolean; filas: number | null; error: string | null; simulada: boolean } | null;
  ultima_exitosa: string | null;
  /** null = ya se puede actualizar. */
  siguiente_permitida: string | null;
  espera_horas: number;
  en_curso: boolean;
  simulada: boolean;
};

export type CambioCatalogo = { id: string; nombre: string; precio?: number | null; antes?: number | null; despues?: number | null };

export type ResultadoCatalogoDevellab = {
  ok: true;
  simulada: boolean;
  descarga: { estudios: number; con_precio: number; bajas: number };
  resumen: {
    estudios: number;
    con_precio: number;
    perfiles: number;
    sin_nombre_en: number;
    marcados: number | null; // null = sin marcas: se refresca y ofrece todo
    refrescados: number;
    congelados: number;
    nuevos: CambioCatalogo[];
    quitados: CambioCatalogo[];
    cambios_precio: CambioCatalogo[];
  };
  sitio: { estado: "ok" | "omitido" | "error"; detalle: string };
  estado: EstadoCatalogoDevellab;
};

export const sucursalesApi = {
  lista: () => api.get<{ sucursales: Sucursal[] }>("/sucursales").then((r) => r.data.sucursales),
  actualizar: (id: string, d: Partial<{ devellab_branch_id: number | null }>) => api.patch(`/sucursales/${encodeURIComponent(id)}`, d),
};

export type CitaCambios = Partial<{
  estado: EstadoCita;
  notas: string | null;
  fecha: string;
  hora: string;
  sucursal_id: string;
  paciente_nombre: string | null;
  paciente_apellidos: string | null;
  paciente_sexo: "M" | "F" | null;
  fecha_nacimiento: string | null;
}>;

export const citasApi = {
  lista: (f: { desde?: string; hasta?: string; sucursal?: string; estado?: string }) =>
    api.get<{ citas: Cita[] }>("/citas", { params: limpio(f) }).then((r) => r.data.citas),
  actualizar: (folio: string, d: CitaCambios) =>
    api.patch<{ ok: true; devellab_estado: EstadoDevellab; aviso?: string }>(`/citas/${encodeURIComponent(folio)}`, d).then((r) => r.data),
  enviarDevellab: (folio: string) =>
    api
      .post<{ ok: boolean; devellab_estado: EstadoDevellab; devellab_order_id: number | null; devellab_error: string | null }>(`/citas/${encodeURIComponent(folio)}/devellab`)
      .then((r) => r.data),
  /** Estudios sin match: asignar cada texto a un servicio del catálogo o quitarlo. Sin pendientes, la cita sale a Devellab. */
  porConfirmar: (folio: string, d: { asignar?: { texto: string; servicio_id: string }[]; quitar?: string[] }) =>
    api
      .post<{ ok: true; estudios_por_confirmar: string[]; devellab_estado: EstadoDevellab }>(`/citas/${encodeURIComponent(folio)}/por-confirmar`, { asignar: [], quitar: [], ...d })
      .then((r) => r.data),
  /** Pago por revisar en Devellab: reintentar ApplyPayment, o marcarlo como ya registrado / resuelto allá. */
  pagoDevellab: (folio: string, accion: "reintentar" | "aplicado" | "resuelto") =>
    api
      .post<{ ok: true; devellab_pago_estado: EstadoPagoDevellab | null; devellab_payment_id: number | null; devellab_pago_error: string | null }>(`/citas/${encodeURIComponent(folio)}/devellab-pago`, { accion })
      .then((r) => r.data),
};

export type EstudioLeido = {
  n: number;
  texto: string;
  lectura: string | null;
  subopcion: string | null;
  confianza: "alta" | "media" | "baja";
  estado: "coincide" | "ambiguo" | "no_encontrado";
  servicio?: { id: string; nombre: string; precio_mxn: number | null };
  candidatos?: { id: string; nombre: string }[];
  nombre_sugerido?: string;
};

export type OrdenMedica = {
  id: string;
  estado: "leida" | "ilegible" | "confirmada" | "vencida" | "error";
  cita_folio: string | null;
  conversacion_id: string | null;
  mime: string;
  archivo_disponible: boolean;
  borrar_en: string;
  created_at: string;
  extraccion: { legible: boolean; completa: boolean; medico: string | null; fecha: string | null; indicaciones: string[]; dudas: string[] } | null;
  coincidencias: EstudioLeido[] | null;
  confirmado: { estudios: { id: string; nombre: string; opcion: string | null }[]; por_confirmar: string[]; quitados: string[]; confirmado_en: string } | null;
  modelo: string | null;
  costo_usd: number;
};

/** Órdenes médicas que suben los pacientes por el chat (blancarte-api/lib/orden-medica.js). */
export const ordenesApi = {
  detalle: (id: string) => api.get<{ orden: OrdenMedica }>(`/ordenes/${encodeURIComponent(id)}`).then((r) => r.data.orden),
  /** El archivo va con el Bearer del panel: se pide como blob y se muestra con un object URL. */
  archivo: (id: string) => api.get<Blob>(`/ordenes/${encodeURIComponent(id)}/archivo`, { responseType: "blob" }).then((r) => r.data),
};

/** Archivo de un adjunto de la conversación, como blob (va con el Bearer del panel). */
export function archivoDeAdjunto(a: Adjunto): Promise<Blob> {
  const ruta =
    a.tipo === "orden"
      ? `/ordenes/${encodeURIComponent(a.id)}/archivo`
      : a.tipo === "resultado"
        ? `/resultados/${encodeURIComponent(String(a.id))}/archivo`
        : `/chat-archivos/${encodeURIComponent(a.id)}/archivo`;
  return api.get<Blob>(ruta, { responseType: "blob" }).then((r) => r.data);
}

export type ConfigDevellab = {
  devellab_hora_envio: string;
  devellab_envio_activo: boolean;
  vigilante_en_este_proceso: boolean;
  customer_configurado: boolean;
  sucursales_sin_branch: number;
  cola: { pendientes: number; errores: number; vencidas: number };
};

export const configuracionApi = {
  ver: () => api.get<ConfigDevellab>("/configuracion").then((r) => r.data),
  actualizar: (d: Partial<{ devellab_hora_envio: string; devellab_envio_activo: boolean }>) => api.patch("/configuracion", d),
};

export type EstadoMP = {
  configurado: boolean;
  /** MP_CLIENT_ID, MP_CLIENT_SECRET y MP_REDIRECT_URI listos: se puede conectar con el botón (OAuth). */
  oauth: boolean;
  modoPrueba: boolean;
  webhook: boolean;
  cuenta: {
    mp_user_id: number;
    public_key: string;
    expira_at: string | null;
    live_mode: boolean;
    estado: "activa" | "revocada";
    conectada_at: string;
    updated_at: string;
  } | null;
};

export const mpApi = {
  estado: () => api.get<EstadoMP>("/mp/estado").then((r) => r.data),
  /** URL de autorización de Mercado Pago (state + PKCE ya guardados); el navegador navega a ella. */
  conectarOAuth: (produccion?: boolean) => api.post<{ url: string }>("/mp/conectar", produccion ? { produccion } : {}).then((r) => r.data),
  credenciales: (d: { accessToken: string; publicKey: string; produccion?: boolean }) =>
    api.post<{ ok: true; mpUserId: number; email: string | null; liveMode: boolean }>("/mp/credenciales", d).then((r) => r.data),
  desconectar: () => api.post("/mp/desconectar"),
};

export const pacientesApi = {
  lista: (q?: string) => api.get<{ pacientes: PacienteFila[] }>("/pacientes", { params: limpio({ q }) }).then((r) => r.data.pacientes),
  detalle: (id: number) => api.get<PacienteDetalle>(`/pacientes/${id}`).then((r) => r.data),
  actualizar: (id: number, d: Partial<{ nombre: string; email: string | null; empresa: string | null; requiere_factura: boolean }>) => api.patch(`/pacientes/${id}`, d),
  borrar: (id: number) => api.delete<{ ok: true; citas: number; cotizaciones: number }>(`/pacientes/${id}`).then((r) => r.data),
};

export const conversacionesApi = {
  lista: (f: { canal?: string; q?: string; pausado?: string; no_leidos?: string } = {}) =>
    api.get<{ conversaciones: ConversacionFila[] }>("/conversaciones", { params: limpio(f) }).then((r) => r.data.conversaciones),
  detalle: (id: string) => api.get<ConversacionDetalle>(`/conversaciones/${id}`).then((r) => r.data),
  enviar: (id: string, texto: string) => api.post<{ mensaje: Mensaje; control: Control; whatsapp?: EnvioWhatsApp }>(`/conversaciones/${id}/mensajes`, { texto }).then((r) => r.data),
  borrar: (id: string) => api.delete(`/conversaciones/${id}`),
  noLeidas: () => api.get<NoLeidas>("/conversaciones/no-leidas").then((r) => r.data),
  marcarLeida: (id: string) => api.post(`/conversaciones/${id}/leido`),
  quitarSoporte: (id: string) => api.delete<{ control: Control }>(`/conversaciones/${id}/soporte`).then((r) => r.data.control),
  bot: (id: string, pausado: boolean) => api.patch<{ control: Control }>(`/conversaciones/${id}`, { bot_pausado: pausado }).then((r) => r.data.control),
};

// ─── Etiquetas ───────────────────────────────────────────────────────────────

export const ESTADOS_CITA: Record<EstadoCita, { label: string; color: string; clase: string }> = {
  pendiente: { label: "Pendiente", color: "#d4a017", clase: "bg-warning-soft text-warning-foreground" },
  confirmada: { label: "Confirmada", color: "#0a5b77", clase: "bg-info-soft text-info" },
  atendida: { label: "Atendida", color: "#2e9e6b", clase: "bg-success-soft text-success" },
  no_asistio: { label: "No asistió", color: "#8a8fa3", clase: "bg-muted text-muted-foreground" },
  cancelada: { label: "Cancelada", color: "#c94b4b", clase: "bg-danger-soft text-danger" },
};

export const ESTADOS_DEVELLAB: Record<EstadoDevellab, { label: string; clase: string }> = {
  no_aplica: { label: "Sin enviar (no confirmada)", clase: "bg-muted text-muted-foreground" },
  pendiente: { label: "Se envía el día de la cita", clase: "bg-info-soft text-info" },
  enviando: { label: "Enviando / verificando", clase: "bg-warning-soft text-warning-foreground" },
  enviada: { label: "En Devellab", clase: "bg-success-soft text-success" },
  error: { label: "Error al enviar", clase: "bg-danger-soft text-danger" },
  vencida: { label: "No se envió (pasó el día)", clase: "bg-danger-soft text-danger" },
  revisar: { label: "Estudios por revisar: no se envía", clase: "bg-danger-soft text-danger" },
};

export const ESTADOS_PAGO: Record<EstadoPago, { label: string; clase: string }> = {
  sin_pago: { label: "Sin pago en línea (paga en sucursal)", clase: "bg-muted text-muted-foreground" },
  en_proceso: { label: "Pago en proceso", clase: "bg-warning-soft text-warning-foreground" },
  pagado: { label: "Pagada en línea", clase: "bg-success-soft text-success" },
  rechazado: { label: "Pago rechazado", clase: "bg-danger-soft text-danger" },
  cancelado: { label: "Pago cancelado / vencido", clase: "bg-muted text-muted-foreground" },
  reembolsado: { label: "Reembolsada", clase: "bg-info-soft text-info" },
  contracargo: { label: "Contracargo", clase: "bg-danger-soft text-danger" },
};

export const money = (n: number | null | undefined) =>
  n == null ? "Por confirmar" : new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 }).format(n);

// ─── Usuarios del panel: admin (todo) o sucursal (sus sucursales; migración 033 del API) ───

export type RolPanel = "admin" | "sucursal";

export type UsuarioPanel = {
  id: number;
  nombre: string;
  email: string;
  rol: RolPanel;
  /** Ids de sucursal (solo rol sucursal). */
  sucursales: string[];
  activo: number;
  estado: "pendiente" | "activo" | "inactivo";
  ultimo_acceso: string | null;
  created_at: string;
  invitacion_expira: string | null;
};

/** correoEnviado=false: no hay SMTP o falló; el enlace se comparte a mano. */
export type ResultadoInvitacion = { ok: true; correoEnviado: boolean; enlace?: string };

export const usuariosApi = {
  lista: () => api.get<{ usuarios: UsuarioPanel[]; correo: boolean }>("/usuarios").then((r) => r.data),
  invitar: (d: { email: string; rol: RolPanel; sucursales: string[] }) => api.post<ResultadoInvitacion>("/usuarios", d).then((r) => r.data),
  reenviar: (id: number) => api.post<ResultadoInvitacion>(`/usuarios/${id}/reenviar`).then((r) => r.data),
  cambiarActivo: (id: number, activo: boolean) => api.patch(`/usuarios/${id}`, { activo }),
  cambiarAcceso: (id: number, d: { rol: RolPanel; sucursales: string[] }) => api.patch(`/usuarios/${id}`, d),
  /** Invitación sin activar o usuario desactivado. */
  borrar: (id: number) => api.delete(`/usuarios/${id}`),
};
