// Appelée par la base toutes les 15 minutes. Ne renvoie aucune donnée.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/rappels")({
  server: {
    handlers: {
      POST: async () => {
        const { envoyerRappels } = await import("@/lib/rappels.server");
        await envoyerRappels().catch((e) => console.error("[rappels]", e));
        return new Response(null, { status: 204 });
      },
    },
  },
});
