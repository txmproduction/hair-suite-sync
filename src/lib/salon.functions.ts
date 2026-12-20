import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { localiserAdresse } from "./salon.server";

/**
 * Met à jour la ville, le code postal et la position du salon du gérant connecté
 * d'après son adresse. Appelée à la création et à chaque modification de l'adresse,
 * pour que le salon soit trouvable tout de suite dans la recherche.
 */
export const localiserMonSalonFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: salon } = await context.supabase
      .from("salons")
      .select("id, adresse")
      .eq("gerant_user_id", context.userId)
      .maybeSingle();
    if (!salon) return { ok: false as const, ville: null, codePostal: null };

    const lieu = await localiserAdresse(salon.adresse ?? "");
    // On n'efface jamais une information déjà connue quand l'adresse n'est pas reconnue.
    const maj = {
      ...(lieu.ville !== null ? { ville: lieu.ville } : {}),
      ...(lieu.code_postal !== null ? { code_postal: lieu.code_postal } : {}),
      ...(lieu.latitude !== null ? { latitude: lieu.latitude } : {}),
      ...(lieu.longitude !== null ? { longitude: lieu.longitude } : {}),
    };
    if (Object.keys(maj).length) {
      const { error } = await context.supabase.from("salons").update(maj).eq("id", salon.id);
      if (error) return { ok: false as const, ville: null, codePostal: null };
    }
    return { ok: true as const, ville: lieu.ville, codePostal: lieu.code_postal };
  });
