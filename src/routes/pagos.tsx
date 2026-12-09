// Pagos: la cuenta de Mercado Pago que cobra los pagos en línea de citas (Payment Brick en /es/pagar del sitio).
// Se conecta con un clic por OAuth ("Conectar Mercado Pago": el laboratorio inicia sesión en MP y autoriza a
// ATENEA; vuelve aquí con ?mp=conectado|error) o, para pruebas, pegando Access Token + Public Key (TEST-…).
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { mpApi } from "@/lib/blancarte";
import { errorDe } from "@/lib/api";
import { useAuth } from "@/auth/AuthContext";
import { formatDateTime } from "@/lib/utils";
import { ErrorState, LoadingState, PageHeader, Panel, Pill, Section } from "@/components/ui-kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Busqueda = { mp?: string; motivo?: string };

export const Route = createFileRoute("/pagos")({
  validateSearch: (s: Record<string, unknown>): Busqueda => ({
    ...(typeof s.mp === "string" ? { mp: s.mp } : {}),
    ...(typeof s.motivo === "string" ? { motivo: s.motivo } : {}),
  }),
  component: Pagos,
});

function Pagos() {
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";
  const { mp, motivo } = Route.useSearch();
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({ queryKey: ["mp-estado"], queryFn: mpApi.estado });
  const [confirmaProduccion, setConfirmaProduccion] = useState(false);

  // Regreso del OAuth (blancarte-api GET /mp/callback → /pagos?mp=conectado|error&motivo=…).
  useEffect(() => {
    if (!mp) return;
    if (mp === "conectado") toast.success("Cuenta de Mercado Pago conectada");
    else toast.error(`No se pudo conectar Mercado Pago${motivo ? `: ${motivo}` : ""}`);
    qc.invalidateQueries({ queryKey: ["mp-estado"] });
    navigate({ to: "/pagos", search: {}, replace: true });
  }, [mp, motivo, qc, navigate]);

  const conectarOAuth = useMutation({
    mutationFn: () => mpApi.conectarOAuth(confirmaProduccion),
    onSuccess: ({ url }) => {
      window.location.href = url;
    },
    onError: (err) => toast.error(errorDe(err)),
  });
  const desconectar = useMutation({
    mutationFn: mpApi.desconectar,
    onSuccess: () => {
      toast.success("Cuenta desconectada: las citas ya no ofrecen pago en línea");
      qc.invalidateQueries({ queryKey: ["mp-estado"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  const activa = data?.cuenta?.estado === "activa";
  const vence = data?.cuenta?.expira_at ? new Date(data.cuenta.expira_at) : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeader
        eyebrow="Mercado Pago"
        title="Pagos en línea"
        description="El paciente puede pagar su cita en línea (opcional) desde la tarjeta de la cita en el chat: tarjeta, OXXO o SPEI, sin salir del sitio. El estado del pago se ve en el detalle de cada cita del Calendario."
      />
      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState error={error} />
      ) : data ? (
        <>
          <Section title="Estado">
            <Panel className="space-y-3 p-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <Pill tono={data.configurado ? "success" : "danger"}>{data.configurado ? "API lista (MP_TOKEN_KEY)" : "Falta MP_TOKEN_KEY en blancarte-api"}</Pill>
                {activa ? (
                  <Pill tono={data.cuenta!.live_mode ? "warning" : "primary"}>{data.cuenta!.live_mode ? "Cobros REALES" : "Modo prueba"}</Pill>
                ) : (
                  <Pill tono="muted">Sin cuenta conectada</Pill>
                )}
                <Pill tono={data.webhook ? "success" : "muted"}>{data.webhook ? "Webhook configurado" : "Sin webhook: confirma el conciliador cada 2 min"}</Pill>
              </div>
              {data.cuenta && (
                <dl className="grid grid-cols-2 gap-2">
                  <dt className="text-muted-foreground">Usuario Mercado Pago</dt>
                  <dd>{data.cuenta.mp_user_id}</dd>
                  <dt className="text-muted-foreground">Public Key</dt>
                  <dd className="truncate font-mono text-xs">{data.cuenta.public_key}</dd>
                  <dt className="text-muted-foreground">Estado</dt>
                  <dd>{activa ? "Activa" : "Desconectada"}</dd>
                  <dt className="text-muted-foreground">Conectada</dt>
                  <dd>{formatDateTime(data.cuenta.conectada_at)}</dd>
                  {vence && (
                    <>
                      <dt className="text-muted-foreground">Acceso vence</dt>
                      <dd>{vence.getFullYear() > 2100 ? "No vence (credenciales propias)" : `${formatDateTime(data.cuenta.expira_at!)} (se renueva solo)`}</dd>
                    </>
                  )}
                </dl>
              )}
              {esAdmin && activa && (
                <Button size="sm" variant="outline" disabled={desconectar.isPending} onClick={() => desconectar.mutate()}>
                  Desconectar cuenta
                </Button>
              )}
            </Panel>
          </Section>

          {esAdmin && (
            <Section
              title={activa ? "Cambiar cuenta" : "Conectar cuenta"}
              description="Conecta la cuenta de Mercado Pago del laboratorio con un clic: no se copian credenciales. El dinero de cada pago cae directo en esa cuenta."
            >
              <Panel className="space-y-3 p-4 text-sm">
                {!data.modoPrueba && (
                  <label className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-soft p-3 text-danger">
                    <Checkbox checked={confirmaProduccion} onCheckedChange={(v) => setConfirmaProduccion(v === true)} />
                    <span>La API está en modo producción: los cobros con la cuenta conectada serán reales. Confirmo que quiero cobrar con ella.</span>
                  </label>
                )}
                <Button
                  onClick={() => conectarOAuth.mutate()}
                  disabled={!data.oauth || conectarOAuth.isPending || (!data.modoPrueba && !confirmaProduccion)}
                  title={data.oauth ? undefined : "Falta configurar OAuth en blancarte-api (MP_CLIENT_ID, MP_CLIENT_SECRET, MP_REDIRECT_URI)"}
                >
                  {conectarOAuth.isPending ? "Abriendo Mercado Pago…" : activa ? "Conectar otra cuenta" : "Conectar Mercado Pago"}
                </Button>
                {!data.oauth && (
                  <p className="text-xs text-muted-foreground">
                    Botón no disponible: falta configurar MP_CLIENT_ID, MP_CLIENT_SECRET y MP_REDIRECT_URI en blancarte-api. Mientras, conecta con credenciales.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Se abre Mercado Pago: inicia sesión con la cuenta <b>del laboratorio</b> (la que recibe el dinero) y autoriza la aplicación. Al terminar vuelves aquí.
                  {data.modoPrueba && " Modo prueba: usa el usuario vendedor de prueba, en una ventana de incógnito."}
                </p>
                {data.configurado && <ConCredenciales />}
              </Panel>
            </Section>
          )}
        </>
      ) : null}
    </div>
  );
}

// Sin OAuth: pegar Access Token y Public Key de una cuenta (pruebas, o cuando la cuenta es la misma dueña de la
// app y no puede autorizarse a sí misma). Se guardan cifrados y no vencen.
function ConCredenciales() {
  const qc = useQueryClient();
  const [abierto, setAbierto] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [produccion, setProduccion] = useState(false);

  const guardar = useMutation({
    mutationFn: () => mpApi.credenciales({ accessToken: accessToken.trim(), publicKey: publicKey.trim(), ...(produccion ? { produccion } : {}) }),
    onSuccess: (r) => {
      toast.success(`Cuenta conectada (usuario MP ${r.mpUserId}${r.email ? ` · ${r.email}` : ""}) · ${r.liveMode ? "PRODUCCIÓN" : "prueba"}`);
      setAccessToken("");
      setPublicKey("");
      setProduccion(false);
      setAbierto(false);
      qc.invalidateQueries({ queryKey: ["mp-estado"] });
    },
    onError: (err) => toast.error(errorDe(err)),
  });

  const esProduccion = accessToken.trim().startsWith("APP_USR-");
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    guardar.mutate();
  };

  if (!abierto) {
    return (
      <Button variant="ghost" size="sm" className="px-0 text-primary" onClick={() => setAbierto(true)}>
        Conectar con credenciales (pruebas)
      </Button>
    );
  }
  return (
    <form className="space-y-3 rounded-lg border bg-muted/40 p-4" onSubmit={enviar} autoComplete="off">
      <p className="text-muted-foreground">
        Mercado Pago → Tus integraciones → tu aplicación → Credenciales de prueba (TEST-…). El Access Token se guarda cifrado y nunca se vuelve a mostrar.
      </p>
      <div className="space-y-1">
        <Label htmlFor="mp-at">Access Token</Label>
        <Input id="mp-at" type="password" value={accessToken} onChange={(e) => setAccessToken(e.target.value)} placeholder="TEST-…" spellCheck={false} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="mp-pk">Public Key</Label>
        <Input id="mp-pk" value={publicKey} onChange={(e) => setPublicKey(e.target.value)} placeholder="TEST-…" spellCheck={false} />
      </div>
      {esProduccion && (
        <label className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-soft p-3 text-danger">
          <Checkbox checked={produccion} onCheckedChange={(v) => setProduccion(v === true)} />
          <span>Son credenciales de producción: los cobros serán reales. Confirmo que quiero cobrar con esta cuenta.</span>
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={guardar.isPending || !accessToken.trim() || !publicKey.trim() || (esProduccion && !produccion)}>
          {guardar.isPending ? "Verificando…" : "Conectar"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
