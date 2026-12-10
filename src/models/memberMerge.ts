// Types et libellés de la fusion de fiches, sans dépendance serveur : le
// formulaire d'administration (côté navigateur) les importe.

import {
  CommunicationEmailCode,
  genderOptions,
  statusOptions,
} from "@/models/member";

export type MemberMergeCounts = {
  missions: number;
  teams: number;
  userEvents: number;
  dinumEmails: number;
  matrixAccount: number;
  apiKeys: number;
  serviceAccounts: number;
  startupContacts: number;
  startupFiles: number;
  formations: number;
  badgeRequests: number;
  events: number;
};

/**
 * Champs de la fiche choisis un par un : la fiche finale prend, pour chacun,
 * la valeur de la fiche gardée ou celle de la fiche absorbée.
 */
export const MEMBER_MERGE_FIELDS = [
  "photo",
  "fullname",
  "role",
  "domaine",
  "competences",
  "bio",
  "link",
  "github",
  "primary_email",
  "secondary_email",
  "communication_email",
  "gender",
  "legal_status",
  "average_nb_of_days",
  "workplace",
  "member_type",
] as const;

export type MemberMergeField = (typeof MEMBER_MERGE_FIELDS)[number];

export type MemberMergeSource = "keep" | "absorbed";

/** Champ absent : la valeur de la fiche gardée. */
export type MemberMergeChoices = Partial<
  Record<MemberMergeField, MemberMergeSource>
>;

export const MEMBER_MERGE_FIELD_LABELS: Record<MemberMergeField, string> = {
  photo: "Photo",
  fullname: "Nom complet",
  role: "Rôle",
  domaine: "Domaine",
  competences: "Compétences",
  bio: "Bio",
  link: "Site perso",
  github: "GitHub",
  primary_email: "Email principal",
  secondary_email: "Email secondaire",
  communication_email: "Email de communication",
  gender: "Genre",
  legal_status: "Statut",
  average_nb_of_days: "Jours travaillés par semaine",
  workplace: "Lieu de travail",
  member_type: "Type de membre",
};

/** Ce que la fusion peut reprendre d'une fiche, colonne par colonne. */
export type MemberMergeProfile = {
  fullname: string;
  role: string;
  domaine: string;
  competences: string[];
  bio: string | null;
  link: string | null;
  github: string | null;
  primary_email: string | null;
  secondary_email: string | null;
  communication_email: string | null;
  gender: string | null;
  legal_status: string | null;
  average_nb_of_days: number | null;
  workplace_insee_code: string | null;
  osm_city: string | null;
  member_type: string | null;
  /**
   * Adresse de la photo (stockée sur S3, hors base) : l'action serveur la
   * renseigne, la fusion en base laisse null.
   */
  photo_url: string | null;
};

/** Colonnes du profil que chaque champ emporte avec lui. */
export const MEMBER_MERGE_FIELD_KEYS: Record<
  MemberMergeField,
  readonly (keyof MemberMergeProfile)[]
> = {
  photo: ["photo_url"],
  fullname: ["fullname"],
  role: ["role"],
  domaine: ["domaine"],
  competences: ["competences"],
  bio: ["bio"],
  link: ["link"],
  github: ["github"],
  primary_email: ["primary_email"],
  secondary_email: ["secondary_email"],
  communication_email: ["communication_email"],
  gender: ["gender"],
  legal_status: ["legal_status"],
  average_nb_of_days: ["average_nb_of_days"],
  workplace: ["workplace_insee_code", "osm_city"],
  member_type: ["member_type"],
};

export type MemberMergeSide = {
  uuid: string;
  username: string;
  fullname: string;
  primary_email: string | null;
  secondary_email: string | null;
  /** Fin de la dernière mission, avant fusion : aide à reconnaître la fiche active. */
  last_mission_end: Date | null;
  profile: MemberMergeProfile;
};

export type MemberMergeMission = {
  uuid: string;
  startups: string[];
  start: Date;
  end: Date | null;
  is_hidden: boolean;
  from_absorbed: boolean;
};

export type MemberMergeTeam = {
  uuid: string;
  name: string;
  incubator_id: string;
  incubator_title: string | null;
  from_absorbed: boolean;
};

export type MemberMergeResult = {
  keep: MemberMergeSide;
  absorbed: MemberMergeSide;
  /** Ce qui a quitté la fiche absorbée pour la fiche gardée. */
  counts: MemberMergeCounts;
  /** Ce que chaque fiche avait avant la fusion. */
  before: { keep: MemberMergeCounts; absorbed: MemberMergeCounts };
  /** Ce qu'a la fiche gardée une fois la fusion faite. */
  after: MemberMergeCounts;
  /** Missions et équipes de la fiche gardée après fusion. */
  missions: MemberMergeMission[];
  teams: MemberMergeTeam[];
  /** Champs dont la valeur vient de la fiche absorbée. */
  fieldsFromAbsorbed: MemberMergeField[];
};

export const MEMBER_MERGE_LABELS: Record<keyof MemberMergeCounts, string> = {
  missions: "Missions",
  teams: "Équipes",
  userEvents: "Étapes de checklist",
  dinumEmails: "Adresses DINUM rattachées",
  matrixAccount: "Compte Tchap",
  apiKeys: "Clefs d'API",
  serviceAccounts: "Comptes de service (Sentry, Matomo…)",
  startupContacts: "Contacts incubateur / DINUM de produits",
  startupFiles: "Documents produit déposés ou supprimés",
  formations: "Inscriptions aux formations",
  badgeRequests: "Demandes de badge",
  events: "Lignes d'historique",
};

const nonBlank = (value: string | null | undefined) =>
  value && value.trim() ? value.trim() : null;

const optionName = (
  options: readonly { key: string; name: string }[],
  key: string | null,
) => (key ? (options.find((o) => o.key === key)?.name ?? key) : null);

/** Valeur lisible d'un champ, null quand il est vide. */
export function memberMergeFieldText(
  profile: MemberMergeProfile,
  field: MemberMergeField,
): string | null {
  switch (field) {
    case "photo":
      return profile.photo_url ? "Photo de profil" : null;
    case "competences":
      return profile.competences.length ? profile.competences.join(", ") : null;
    case "communication_email":
      if (profile.communication_email === CommunicationEmailCode.SECONDARY)
        return "Email secondaire";
      if (profile.communication_email === CommunicationEmailCode.PRIMARY)
        return "Email principal";
      return null;
    case "gender":
      return optionName(genderOptions, profile.gender);
    case "legal_status":
      return optionName(statusOptions, profile.legal_status);
    case "average_nb_of_days":
      return profile.average_nb_of_days === null
        ? null
        : `${profile.average_nb_of_days} jour${profile.average_nb_of_days > 1 ? "s" : ""}`;
    case "workplace":
      return (
        [nonBlank(profile.workplace_insee_code), nonBlank(profile.osm_city)]
          .filter(Boolean)
          .join(" · ") || null
      );
    default:
      return nonBlank(profile[field]);
  }
}

/**
 * Deux photos sont deux fichiers distincts même quand leur libellé est le
 * même : il y a un choix à faire dès que l'une des deux fiches en a une.
 */
export function memberMergeFieldDiffers(
  keep: MemberMergeProfile,
  absorbed: MemberMergeProfile,
  field: MemberMergeField,
): boolean {
  if (field === "photo") return !!(keep.photo_url || absorbed.photo_url);
  return (
    memberMergeFieldText(keep, field) !== memberMergeFieldText(absorbed, field)
  );
}

/**
 * Par défaut la fiche gardée l'emporte, sauf quand son champ est vide et que
 * l'autre fiche l'a rempli. Seuls les champs qui diffèrent ont un choix.
 */
export function defaultMemberMergeChoices(
  keep: MemberMergeProfile,
  absorbed: MemberMergeProfile,
): MemberMergeChoices {
  const choices: MemberMergeChoices = {};
  for (const field of MEMBER_MERGE_FIELDS) {
    if (!memberMergeFieldDiffers(keep, absorbed, field)) continue;
    choices[field] =
      memberMergeFieldText(keep, field) === null &&
      memberMergeFieldText(absorbed, field) !== null
        ? "absorbed"
        : "keep";
  }
  return choices;
}

/** La fiche telle qu'elle sera après fusion, champ par champ. */
export function mergedMemberProfile(
  keep: MemberMergeProfile,
  absorbed: MemberMergeProfile,
  choices: MemberMergeChoices,
): MemberMergeProfile {
  const merged = { ...keep };
  for (const field of MEMBER_MERGE_FIELDS) {
    if (choices[field] !== "absorbed") continue;
    for (const key of MEMBER_MERGE_FIELD_KEYS[field]) {
      (merged as Record<string, unknown>)[key] = absorbed[key];
    }
  }
  return merged;
}
