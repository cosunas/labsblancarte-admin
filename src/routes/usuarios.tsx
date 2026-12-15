import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, Loader2, Mail, Plus, Power, PowerOff } from "lucide-react";
import { toast } from "sonner";
import { sucursalesApi, usuariosApi, type ResultadoInvitacion, type RolPanel, type Sucursal, type UsuarioPanel } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { useAuth } from "@/auth/AuthContext";
import { formatDateTime, formatRelative } from "@/lib/utils";
import { BorrarConConfirmacion, EmptyState, ErrorState, LoadingState, PageHeader, Panel, Pill } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/usuarios")({ component: Usuarios });

const ESTADO: Record<UsuarioPanel["estado"], { texto: string; tono: "success" | "warning" | "muted" }> = {
  activo: { texto: "Activo", tono: "success" },
  pendiente: { texto: "Invitación pendiente", tono: "warning" },
  inactivo: { texto: "Desactivado", tono: "muted" },
};

function Usuarios() {
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const datos = useQuery({ queryKey: ["usuarios"], queryFn: usuariosApi.lista });
  const { data: sucursales = [] } = useQuery({ queryKey: ["sucursales"], queryFn: sucursalesApi.lista });
  const nombreSucursal = (id: string) => sucursales.find((s) => s.id === id)?.nombre ?? id;
  const [invitando, setInvitando] = useState(false);
  const [editando, setEditando] = useState<UsuarioPanel | null>(null);
  // Enlace para compartir a mano cuando el correo no salió.
  const [enlace, setEnlace] = useState<{ email: string; url: string } | null>(null);

  const recargar = () => qc.invalidateQueries({ queryKey: ["usuarios"] });

  const avisar = (email: string, r: ResultadoInvitacion) => {
    if (r.correoEnviado) toast.success(`Invitación enviada a ${email}`);
    else if (r.enlace) setEnlace({ email, url: r.enlace });
  };

  const reenviar = useMutation({
    mutationFn: (u: UsuarioPanel) => usuariosApi.reenviar(u.id),
    onSuccess: (r, u) => {
      avisar(u.email, r);
      recargar();
    },
    onError: (err) => toast.error(errorDe(err, "No se pudo reenviar")),
  });

  const cambiarActivo = useMutation({
    mutationFn: (u: UsuarioPanel) => usuariosApi.cambiarActivo(u.id, !u.activo),
    onSuccess: (_, u) => {
      toast.success(u.activo ? `${u.nombre} ya no puede entrar al panel` : `${u.nombre} puede volver a entrar`);
      recargar();
    },
    onError: (err) => toast.error(errorDe(err, "No se pudo cambiar")),
  });

  return (
    <>
      <PageHeader
        eyebrow="Acceso"
        title="Usuarios"
        description="Personas con acceso al panel. Administrador: ve todo, incluidas las conversaciones en tiempo real. Sucursal: solo las citas y pacientes de sus sucursales, y la conversación de cada cita hasta 1 hora después de la cita. Al agregar un correo le llega un enlace para crear su contraseña (vence en 72 horas)."
        actions={
          <Button onClick={() => setInvitando(true)}>
            <Plus className="h-4 w-4" /> Agregar usuario
          </Button>
        }
      />

      {datos.data && !datos.data.correo && (
        <p className="mb-4 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning-foreground">
          El envío de correo no está configurado en la API (SMTP). Al invitar verás el enlace para compartirlo tú.
        </p>
      )}

      {datos.isLoading ? (
        <LoadingState />
      ) : datos.error ? (
        <ErrorState error={datos.error} />
      ) : !datos.data?.usuarios.length ? (
        <EmptyState>Aún no hay usuarios.</EmptyState>
      ) : (
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Usuario</TableHead>
                <TableHead>Acceso</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="hidden md:table-cell">Último acceso</TableHead>
                <TableHead className="w-0 text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {datos.data.usuarios.map((u) => {
                const yo = u.id === usuario?.id;
                const e = ESTADO[u.estado];
                return (
                  <TableRow key={u.id}>
                    <TableCell>
                      <span className="font-semibold text-brand-ink">
                        {u.estado === "pendiente" ? u.email : u.nombre}
                        {yo && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(tú)</span>}
                      </span>
                      {u.estado !== "pendiente" && <span className="block text-xs text-muted-foreground">{u.email}</span>}
                    </TableCell>
                    <TableCell>
                      {u.rol === "admin" ? (
                        <Pill>Administrador</Pill>
                      ) : (
                        <>
                          <Pill tono="warning">Sucursal</Pill>
                          <span className="block pt-1 text-xs text-muted-foreground">{u.sucursales.map(nombreSucursal).join(", ") || "Sin sucursal"}</span>
                        </>
                      )}
                    </TableCell>
                    <TableCell>
                      <Pill tono={e.tono}>{e.texto}</Pill>
                      {u.estado === "pendiente" && (
                        <span className="block pt-1 text-xs text-muted-foreground">
                          {u.invitacion_expira && new Date(u.invitacion_expira) > new Date()
                            ? `Enlace vence ${formatDateTime(u.invitacion_expira)}`
                            : "Enlace vencido: reenvía la invitación"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {u.ultimo_acceso ? <span title={formatDateTime(u.ultimo_acceso)}>{formatRelative(u.ultimo_acceso)}</span> : "—"}
                    </TableCell>
                    <TableCell>
                      {/* Tres columnas fijas (Acceso · Reenviar/Desactivar/Activar · Eliminar) para que los botones queden alineados entre filas. */}
                      <div className="ml-auto grid w-max grid-cols-[6.75rem_8.75rem_2.25rem] items-center gap-1.5">
                        <div>
                          {!yo && (
                            <Button variant="outline" size="sm" className="w-full" onClick={() => setEditando(u)}>
                              <KeyRound className="h-4 w-4" />
                              Acceso
                            </Button>
                          )}
                        </div>
                        <div>
                          {u.estado === "pendiente" ? (
                            <Button variant="outline" size="sm" className="w-full" disabled={reenviar.isPending} onClick={() => reenviar.mutate(u)}>
                              {reenviar.isPending && reenviar.variables?.id === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                              Reenviar
                            </Button>
                          ) : (
                            !yo && (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={cambiarActivo.isPending}
                                onClick={() => cambiarActivo.mutate(u)}
                                className={u.activo ? "w-full text-destructive hover:bg-danger-soft hover:text-destructive" : "w-full"}
                              >
                                {u.activo ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                                {u.activo ? "Desactivar" : "Activar"}
                              </Button>
                            )
                          )}
                        </div>
                        <div className="flex justify-center">
                          {u.estado === "pendiente" ? (
                            <BorrarConConfirmacion
                              etiqueta="Eliminar invitación"
                              titulo="¿Eliminar esta invitación?"
                              descripcion={<p>El enlace enviado a <b>{u.email}</b> deja de funcionar.</p>}
                              onConfirmar={async () => {
                                await usuariosApi.borrar(u.id);
                                toast.success("Invitación eliminada");
                                recargar();
                              }}
                            />
                          ) : (
                            !yo &&
                            !u.activo && (
                              <BorrarConConfirmacion
                                etiqueta="Eliminar usuario"
                                titulo="¿Eliminar este usuario?"
                                descripcion={
                                  <>
                                    <p>
                                      <b>{u.nombre}</b> ({u.email}) se borra del panel. No se puede deshacer; para volver a darle acceso habría que invitarlo de nuevo.
                                    </p>
                                    <p>Sus mensajes en conversaciones conservan su nombre.</p>
                                  </>
                                }
                                onConfirmar={async () => {
                                  await usuariosApi.borrar(u.id);
                                  toast.success("Usuario eliminado");
                                  recargar();
                                }}
                              />
                            )
                          )}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      )}

      <DialogoAcceso
        usuario={editando}
        sucursales={sucursales}
        onCerrar={() => setEditando(null)}
        onGuardado={() => {
          setEditando(null);
          recargar();
        }}
      />
      <DialogoInvitar
        sucursales={sucursales}
        abierto={invitando}
        onCerrar={() => setInvitando(false)}
        onInvitado={(email, r) => {
          setInvitando(false);
          avisar(email, r);
          recargar();
        }}
      />
      <DialogoEnlace enlace={enlace} onCerrar={() => setEnlace(null)} />
    </>
  );
}

/** Rol y, si es de sucursal, sus sucursales (una o más). */
function CamposAcceso({
  rol,
  setRol,
  elegidas,
  setElegidas,
  sucursales,
}: {
  rol: RolPanel;
  setRol: (r: RolPanel) => void;
  elegidas: string[];
  setElegidas: (s: string[]) => void;
  sucursales: Sucursal[];
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label>Rol</Label>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["admin", "Administrador", "Ve todo, conversaciones en tiempo real y usuarios."],
              ["sucursal", "Sucursal", "Solo citas y pacientes de sus sucursales."],
            ] as const
          ).map(([v, titulo, ayuda]) => (
            <button
              key={v}
              type="button"
              onClick={() => setRol(v)}
              className={`rounded-lg border p-2.5 text-left text-sm transition-colors ${rol === v ? "border-primary bg-primary/5" : "hover:bg-muted"}`}
            >
              <span className="block font-medium">{titulo}</span>
              <span className="block text-xs text-muted-foreground">{ayuda}</span>
            </button>
          ))}
        </div>
      </div>
      {rol === "sucursal" && (
        <div className="space-y-1.5">
          <Label>Sucursales</Label>
          <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
            {sucursales.map((s) => (
              <label key={s.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted">
                <input
                  type="checkbox"
                  checked={elegidas.includes(s.id)}
                  onChange={(e) => setElegidas(e.target.checked ? [...elegidas, s.id] : elegidas.filter((x) => x !== s.id))}
                />
                {s.nombre}
              </label>
            ))}
          </div>
          {!elegidas.length && <p className="text-xs text-muted-foreground">Elige al menos una.</p>}
        </div>
      )}
    </div>
  );
}

function DialogoAcceso({
  usuario,
  sucursales,
  onCerrar,
  onGuardado,
}: {
  usuario: UsuarioPanel | null;
  sucursales: Sucursal[];
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [rol, setRol] = useState<RolPanel>("admin");
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!usuario) return;
    setRol(usuario.rol);
    setElegidas(usuario.sucursales);
    setError("");
  }, [usuario]);
  const guardar = useMutation({
    mutationFn: () => usuariosApi.cambiarAcceso(usuario!.id, { rol, sucursales: rol === "sucursal" ? elegidas : [] }),
    onSuccess: () => {
      toast.success("Acceso actualizado");
      onGuardado();
    },
    onError: (err) => setError(errorDe(err, "No se pudo guardar")),
  });
  return (
    <Dialog open={!!usuario} onOpenChange={(o) => !o && !guardar.isPending && onCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Acceso de {usuario?.estado === "pendiente" ? usuario?.email : usuario?.nombre}</DialogTitle>
          <DialogDescription>El cambio aplica en su siguiente acción en el panel.</DialogDescription>
        </DialogHeader>
        <CamposAcceso rol={rol} setRol={setRol} elegidas={elegidas} setElegidas={setElegidas} sucursales={sucursales} />
        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCerrar} disabled={guardar.isPending}>
            Cancelar
          </Button>
          <Button disabled={guardar.isPending || (rol === "sucursal" && !elegidas.length)} onClick={() => guardar.mutate()}>
            {guardar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogoInvitar({
  abierto,
  sucursales,
  onCerrar,
  onInvitado,
}: {
  abierto: boolean;
  sucursales: Sucursal[];
  onCerrar: () => void;
  onInvitado: (email: string, r: ResultadoInvitacion) => void;
}) {
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState<RolPanel>("sucursal");
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [error, setError] = useState("");
  const invitar = useMutation({
    mutationFn: (e: string) => usuariosApi.invitar({ email: e, rol, sucursales: rol === "sucursal" ? elegidas : [] }),
    onSuccess: (r, e) => {
      setEmail("");
      setElegidas([]);
      onInvitado(e, r);
    },
    onError: (err) => setError(errorDe(err, "No se pudo invitar")),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    invitar.mutate(email.trim());
  };

  return (
    <Dialog
      open={abierto}
      onOpenChange={(o) => {
        if (o || invitar.isPending) return;
        setError("");
        onCerrar();
      }}
    >
      <DialogContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Agregar usuario</DialogTitle>
            <DialogDescription>Le llega un correo con un enlace para poner su nombre y su contraseña.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="invitar-email">Correo</Label>
            <Input id="invitar-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </div>
          <CamposAcceso rol={rol} setRol={setRol} elegidas={elegidas} setElegidas={setElegidas} sucursales={sucursales} />
          {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar} disabled={invitar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={invitar.isPending || !email.trim() || (rol === "sucursal" && !elegidas.length)}>
              {invitar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Enviar invitación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DialogoEnlace({ enlace, onCerrar }: { enlace: { email: string; url: string } | null; onCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    if (!enlace) return;
    try {
      await navigator.clipboard.writeText(enlace.url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error("No se pudo copiar; selecciona el enlace y cópialo");
    }
  };
  return (
    <Dialog open={!!enlace} onOpenChange={(o) => !o && onCerrar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Comparte el enlace</DialogTitle>
          <DialogDescription>
            No se pudo enviar el correo a <b>{enlace?.email}</b>. Mándale este enlace por otro medio; sirve una sola vez y vence en 72 horas.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly value={enlace?.url ?? ""} onFocus={(e) => e.target.select()} className="font-mono text-xs" />
          <Button type="button" variant="outline" onClick={copiar} aria-label="Copiar enlace">
            {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
        <DialogFooter>
          <Button onClick={onCerrar}>Listo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
