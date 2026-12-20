# Chantier : droits par employé + PIN tablette partagée — terminé

- [x] Migration : `employes.voit_clients`, colonnes PIN, table `appareils_partages`, fonctions + RLS
- [x] RLS clients selon `voit_clients` ; encaissements INSERT limité à son propre `employe_id`
- [x] RLS encaissements en lecture : gérant / `voit_ca_global` / ses propres encaissements seulement
- [x] Fonctions serveur PIN (liste personnel appareil, déverrouillage, définir PIN, enrôler appareil)
- [x] Écran neutre « Qui êtes-vous ? » + pavé PIN sur route publique (+ lien connexion e-mail gérant)
- [x] Verrou d'inactivité (2 min) + retour à l'écran neutre après encaissement, par rechargement complet
- [x] Admin : interrupteur clients, gestion des PIN, appareils partagés
- [x] Clients en lecture seule et page bloquée sans `voit_clients`
- [x] Vérifications (base + parcours navigateur) : PIN, restrictions, blocage 5 essais, tentatives d'API directes

Abandonné sur demande : réglage « voit_prestations » (prestations actives toujours visibles).

# Réduction Run — photos privées et super-admin

- [x] Passer l'actualisation des abonnés à 60 secondes.
- [x] Remplacer le transfert des photos par des liens signés réutilisés, sans changer la base ni rendre le stockage public.
- [x] Vérifier les photos, les restrictions de chemin et les tests de cache ; rapporter les limites des économies estimées.

# Chantier PWA iPhone : fiche client agenda, photos, « voir ma page », recherche — terminé (non testé sur un vrai iPhone)

- [x] Fiche client (coordonnées, historique, notes) ouverte depuis un rendez-vous de l'agenda
- [x] Bandeau « Retour à mon espace » sur la page publique du salon, sans nouvel onglet
- [x] Gestion des photos du salon (ajout, suppression, ordre, couverture)
- [x] Recherche par nom + ville/coordonnées renseignées à la création et à la modification
- [x] Corriger les salons déjà créés (ville, code postal, position)
- [x] Vérifications au format iPhone

# Relecture complémentaire

- [x] Ne pas confondre un numéro rural à quatre chiffres avec un code postal suisse
- [x] Filtrer les prestations directement en base sans limite intermédiaire de 150 salons
- [x] Vérifier les tests et la recherche publique après ces corrections
