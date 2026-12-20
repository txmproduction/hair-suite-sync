import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { FicheClientContenu } from "@/components/FicheClientContenu";
import { ChevronLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/clients/$clientId")({
  component: FicheClient,
});

function FicheClient() {
  const { clientId } = Route.useParams();
  return (
    <AppShell>
      <Link
        to="/clients"
        className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="mr-1 h-4 w-4" />
        Tous les clients
      </Link>
      <FicheClientContenu clientId={clientId} />
    </AppShell>
  );
}
