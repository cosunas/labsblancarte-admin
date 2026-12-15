import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FlaskConical, UserRound } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { catalogoApi, pacientesApi } from "@/lib/blancarte";
import { useNavegacion } from "@/components/AppLayout";

/** Ctrl/⌘+K: ir a una página, un paciente o un servicio (como en asset-admin). */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const navegacion = useNavegacion();
  const { data: pacientes = [] } = useQuery({ queryKey: ["pacientes", ""], queryFn: () => pacientesApi.lista(), enabled: open });
  const { data: servicios = [] } = useQuery({ queryKey: ["servicios", {}], queryFn: () => catalogoApi.servicios(), enabled: open });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const ir = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Buscar pacientes, servicios o páginas…" />
      <CommandList>
        <CommandEmpty>Sin resultados.</CommandEmpty>
        <CommandGroup heading="Páginas">
          {navegacion.map((item) => (
            <CommandItem key={item.to} value={`Ir a ${item.label}`} onSelect={() => ir(() => navigate({ to: item.to }))}>
              <item.icon className="mr-2 h-4 w-4" />
              Ir a {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        {pacientes.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Pacientes">
              {pacientes.map((p) => (
                <CommandItem key={p.id} value={`${p.nombre} ${p.telefono} ${p.email ?? ""} paciente-${p.id}`} onSelect={() => ir(() => navigate({ to: "/pacientes", search: { id: p.id } }))}>
                  <UserRound className="mr-2 h-4 w-4" />
                  {p.nombre}
                  <span className="ml-2 truncate text-xs text-muted-foreground">{p.telefono}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        {servicios.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Servicios">
              {servicios.map((s) => (
                <CommandItem key={s.id} value={`${s.nombre} ${s.id}`} onSelect={() => ir(() => navigate({ to: "/servicios", search: { id: s.id } }))}>
                  <FlaskConical className="mr-2 h-4 w-4" />
                  {s.nombre}
                  <span className="ml-2 truncate text-xs text-muted-foreground">{s.categoria}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
