# Laboratorio Blancarte · panel de administración

Vite 7 · React 19 · TanStack Router y Query · Tailwind 4 · shadcn/ui. Diseño igual al de los paneles de Asset y Atenea (barra superior con pestañas subrayadas, Ctrl K, encabezados en mayúsculas, tablas en tarjeta) con la marca de Blancarte: navy, azul profundo, teal y Source Sans 3. Habla con `blancarte-api` (`/admin/*` y el WebSocket `/ws/panel`).

```bash
cp .env.example .env.local   # VITE_API_URL y PORT
npm install
npm run dev                  # http://localhost:5173 (o el PORT de .env.local)
npm run build
```

El origen del panel (p. ej. `http://localhost:5173`) debe estar en `ADMIN_ORIGINS` de la API. Los usuarios se crean en la API: `npm run admin:crear -- --email correo --nombre "Nombre"`.

## Pestañas

- **Conversaciones**: livechat del sitio (WhatsApp aparece como filtro hasta que se conecte). Lista en vivo y el hilo de cada conversación. El interruptor "Bot activo" pausa el bot; escribir como asesor también lo pausa. El bot se reactiva solo a las 24 h (`BLANCARTE_PAUSA_HORAS`) o con el interruptor. El cliente ve las respuestas del asesor en el widget del sitio en unos segundos.
- **Calendario**: citas por semana, día o mes, filtro por sucursal y colores por estado. Clic para ver la cita y cambiar estado o notas; arrastrar para reagendar (respeta horario, capacidad y la ventana de 14 días).
- **Pacientes**: personas con al menos una cita. Detalle con datos de contacto editables, citas, cotizaciones y conversaciones.
- **Borrar** (solo rol `admin`): conversaciones (con sus mensajes; sus citas y cotizaciones se conservan) y pacientes (con sus citas y cotizaciones; sus conversaciones quedan como visitante). Siempre con confirmación.
- **Servicios**: catálogo completo con filtros. Crear y editar todos los campos (precio, ayuno, entrega, descripciones, variantes, estudios de un perfil). Desactivar en vez de borrar.

## Estructura

- `src/routes/`: una ruta por pestaña (rutas por archivo de TanStack Router; `routeTree.gen.ts` se genera solo).
- `src/lib/api.ts`: axios con el access token solo en memoria; el refresh token es una cookie httpOnly de la API. Al abrir y ante un 401 renueva una vez (`/auth/refresh`) y reintenta. `src/lib/blancarte.ts`: tipos y llamadas.
- `src/lib/ws.ts` + `src/hooks/usePanelEventos.ts`: WebSocket compartido con reconexión (adaptado de Licon). Sin socket, el hilo se consulta cada 15 s.
- `src/components/conversaciones/Hilo.tsx`: hilo, control del bot y caja de respuesta.
