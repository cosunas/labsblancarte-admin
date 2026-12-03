// Pagos: la cuenta de Mercado Pago que cobra los pagos en línea de citas (Payment Brick en /es/pagar del sitio).
// Por ahora se conecta con credenciales propias (TEST-… para pruebas). La conexión por OAuth con la cuenta del
// laboratorio llega cuando pasemos a producción.
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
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

export const Route = createFileRoute("/pagos")({ component: Pagos });

function Pagos() {
  const qc = useQueryClient();
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === "admin";
  const { data, isLoading, error } = useQuery({ queryKey: ["mp-estado"], queryFn: mpApi.estado });
  const [accessToken, setAccessToken] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [produccion, setProduccion] = useState(false);

  const conectar = useMutation({
    mutationFn: () => mpApi.conectar({ accessToken: accessToken.trim(), publicKey: publicKey.trim(), ...(produccion ? { produccion } : {}) }),
    onSuccess: (r) => {
      toast.success(`Cuenta conectada (usuario MP ${r.mpUserId}${r.email ? ` · ${r.email}` : ""}) · ${r.liveMode ? "PRODUCCIÓN" : "prueba"}`);
      setAccessToken("");
      setPublicKey("");
      setProduccion(false);
      qc.invalidateQueries({ queryKey: ["mp-estado"] });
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

  const esProduccion = accessToken.trim().startsWith("APP_USR-");
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    conectar.mutate();
  };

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
                {data.cuenta?.estado === "activa" ? (
                  <Pill tono={data.cuenta.live_mode ? "warning" : "primary"}>{data.cuenta.live_mode ? "Cobros REALES" : "Modo prueba"}</Pill>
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
                  <dd>{data.cuenta.estado === "activa" ? "Activa" : "Desconectada"}</dd>
                  <dt className="text-muted-foreground">Actualizada</dt>
                  <dd>{formatDateTime(data.cuenta.updated_at)}</dd>
                </dl>
              )}
              {esAdmin && data.cuenta?.estado === "activa" && (
                <Button size="sm" variant="outline" disabled={desconectar.isPending} onClick={() => desconectar.mutate()}>
                  Desconectar cuenta
                </Button>
              )}
            </Panel>
          </Section>

          {esAdmin && (
            <Section
              title={data.cuenta?.estado === "activa" ? "Cambiar cuenta" : "Conectar cuenta"}
              description="Mercado Pago → Tus integraciones → tu aplicación → Credenciales de prueba (TEST-…). El Access Token se guarda cifrado y nunca se vuelve a mostrar."
            >
              <Panel className="p-4">
                <form className="space-y-3 text-sm" onSubmit={enviar} autoComplete="off">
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
                  <Button type="submit" disabled={conectar.isPending || !accessToken.trim() || !publicKey.trim() || (esProduccion && !produccion)}>
                    {conectar.isPending ? "Verificando…" : "Conectar"}
                  </Button>
                </form>
              </Panel>
            </Section>
          )}
        </>
      ) : null}
    </div>
  );
}
