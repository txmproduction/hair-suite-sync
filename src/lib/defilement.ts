/**
 * Descend (ou remonte) la page en la faisant défiler sous les yeux du visiteur :
 * départ doux, accélération, arrivée douce. S'arrête dès que le visiteur reprend la main.
 */
export function defilerVers(cible: () => number, duree = 1400) {
  const limite = () => document.documentElement.scrollHeight - window.innerHeight;
  const arrivee = () => Math.max(0, Math.min(cible(), limite()));
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo({ top: arrivee(), behavior: "instant" });
    return () => {};
  }
  const depart = window.scrollY;
  let debut: number | null = null;
  let image = 0;
  const gestes = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
  const arreter = () => {
    cancelAnimationFrame(image);
    gestes.forEach((g) => window.removeEventListener(g, arreter));
  };
  const avancer = (t: number) => {
    debut ??= t;
    const p = Math.min(1, (t - debut) / duree);
    const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    // La cible est relue à chaque image : les photos qui se chargent déplacent la page.
    window.scrollTo({ top: depart + (arrivee() - depart) * e, behavior: "instant" });
    if (p < 1) image = requestAnimationFrame(avancer);
    else arreter();
  };
  gestes.forEach((g) => window.addEventListener(g, arreter, { passive: true }));
  image = requestAnimationFrame(avancer);
  return arreter;
}

/** Descend jusqu'à la partie réservée aux professionnels de la page d'accueil. */
export const descendreVersPro = () =>
  defilerVers(() => {
    const section = document.getElementById("pro");
    return section ? section.getBoundingClientRect().top + window.scrollY : window.scrollY;
  });
