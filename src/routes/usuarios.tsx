import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Check, Copy, Loader2, Mail, Plus, Power, PowerOff } from "lucide-react";
import { toast } from "sonner";
import { usuariosApi, type ResultadoInvitacion, type UsuarioPanel } from "@/lib/blancarte";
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
  const [invitando, setInvitando] = useState(false);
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
        description="Personas con acceso al panel. Todas tienen los mismos permisos. Al agregar un correo le llega un enlace para crear su contraseña (vence en 72 horas)."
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
                      <div className="flex items-center justify-end gap-1">
                        {u.estado === "pendiente" ? (
                          <>
                            <Button variant="outline" size="sm" disabled={reenviar.isPending} onClick={() => reenviar.mutate(u)}>
                              {reenviar.isPending && reenviar.variables?.id === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                              Reenviar
                            </Button>
                            <BorrarConConfirmacion
                              etiqueta="Eliminar invitación"
                              titulo="¿Eliminar esta invitación?"
                              descripcion={<p>El enlace enviado a <b>{u.email}</b> deja de funcionar.</p>}
                              onConfirmar={async () => {
                                await usuariosApi.borrarInvitacion(u.id);
                                toast.success("Invitación eliminada");
                                recargar();
                              }}
                            />
                          </>
                        ) : (
                          !yo && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={cambiarActivo.isPending}
                              onClick={() => cambiarActivo.mutate(u)}
                              className={u.activo ? "text-destructive hover:bg-danger-soft hover:text-destructive" : undefined}
                            >
                              {u.activo ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                              {u.activo ? "Desactivar" : "Activar"}
                            </Button>
                          )
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      )}

      <DialogoInvitar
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

function DialogoInvitar({ abierto, onCerrar, onInvitado }: { abierto: boolean; onCerrar: () => void; onInvitado: (email: string, r: ResultadoInvitacion) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const invitar = useMutation({
    mutationFn: (e: string) => usuariosApi.invitar(e),
    onSuccess: (r, e) => {
      setEmail("");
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
          {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCerrar} disabled={invitar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={invitar.isPending || !email.trim()}>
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
