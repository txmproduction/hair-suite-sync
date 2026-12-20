import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft } from "lucide-react";

/**
 * Bandeau affiché au pro connecté qui consulte la page publique de son propre salon.
 * Indispensable dans l'app installée sur téléphone, où il n'y a ni barre d'adresse
 * ni bouton retour : sans lui, impossible de revenir à l'espace pro.
 */
export function BandeauEspacePro({ slug }: { slug: string }) {
  const ref = useRef<HTMLDivElement>(null);

  // Lecture réservée aux membres du salon : aucune ligne pour un visiteur ou un autre salon.
  const { data: estMonSalon = false } = useQuery({
    queryKey: ["mon-salon-public", slug],
    staleTime: 60_000,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) return false;
      const { data } = await supabase.from("salons").select("id").eq("slug", slug).maybeSingle();
      return !!data;
    },
  });

  // L'en-tête collant de la page se place sous le bandeau plutôt que derrière lui.
  useEffect(() => {
    const racine = document.documentElement;
    if (!estMonSalon || !ref.current) return;
    const el = ref.current;
    const maj = () => racine.style.setProperty("--bandeau-pro", `${el.offsetHeight}px`);
    maj();
    const obs = new ResizeObserver(maj);
    obs.observe(el);
    return () => {
      obs.disconnect();
      racine.style.removeProperty("--bandeau-pro");
    };
  }, [estMonSalon]);

  if (!estMonSalon) return null;
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Retour à l'espace pro"
      className="sticky top-0 z-50 bg-foreground text-background pt-[env(safe-area-inset-top)]"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm">
        <span>Vous consultez votre page publique</span>
        <Link
          to="/agenda"
          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-background px-3 font-medium text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Retour à mon espace
        </Link>
      </div>
    </div>
  );
}
