import { canEditMemberFullInfo } from "@/lib/authorization/member";

type MissionLike = {
  is_hidden?: boolean | null;
  start: Date;
  end?: Date | null;
  startups?: string[] | null;
};

type StartupRowLike = { uuid: string };

/**
 * Une mission masquee ne s'affiche sur la fiche membre que pour la personne,
 * les admins et les equipes d'incubateur (ceux qui peuvent modifier toute la
 * fiche, cf. canEditMemberFullInfo).
 */
export async function canSeeHiddenMissions({
  isCurrentUser,
  memberUuid,
  sessionUser,
}: {
  isCurrentUser: boolean;
  memberUuid: string;
  sessionUser: Parameters<typeof canEditMemberFullInfo>[0]["sessionUser"];
}): Promise<boolean> {
  if (isCurrentUser) return true;
  return canEditMemberFullInfo({ memberUuid, sessionUser });
}

/**
 * Retire les missions masquees, et les produits qui ne viennent que d'elles.
 * A appliquer cote serveur : la page membre est un composant client, tout ce
 * qu'on lui passe part dans le navigateur.
 *
 * Le filtre des produits se fait sur l'uuid, pas sur les dates : les dates des
 * missions (jsonArrayFrom, minuit UTC) et celles de getUserStartups (pg, minuit
 * heure locale) ne tombent pas sur le meme instant.
 */
export function withoutHiddenMissions<
  M extends MissionLike,
  S extends StartupRowLike,
>(missions: M[], startups: S[]): { missions: M[]; startups: S[] } {
  const visible = missions.filter((m) => !m.is_hidden);
  const visibleStartupUuids = new Set(visible.flatMap((m) => m.startups ?? []));
  return {
    missions: visible,
    startups: startups.filter((s) => visibleStartupUuids.has(s.uuid)),
  };
}
