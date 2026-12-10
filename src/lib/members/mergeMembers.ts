import { Kysely, sql } from "kysely";
import type { Updateable } from "kysely";

import { DB } from "@/@types/db";
import { NoDataError, ValidationError } from "@/lib/error";
import { addEvent } from "@/lib/events";
import { db as database } from "@/lib/kysely";
import { EventCode } from "@/models/actionEvent/actionEvent";
import {
  MEMBER_MERGE_FIELDS,
  MEMBER_MERGE_FIELD_KEYS,
  MemberMergeChoices,
  MemberMergeCounts,
  MemberMergeField,
  MemberMergeProfile,
  MemberMergeResult,
  MemberMergeSide,
  memberMergeFieldDiffers,
} from "@/models/memberMerge";

export type {
  MemberMergeChoices,
  MemberMergeCounts,
  MemberMergeResult,
  MemberMergeSide,
};

/**
 * Fusion de deux fiches d'une même personne : tout ce qui est rattaché à la
 * fiche absorbée passe sur la fiche gardée, puis la fiche absorbée est
 * supprimée. Champ par champ (nom, rôle, bio, emails…), `choices` dit quelle
 * fiche donne sa valeur ; par défaut, la fiche gardée.
 *
 * Hors fusion, volontairement : la photo (sur S3, l'action serveur s'en
 * charge), la boîte mail @beta.gouv.fr de la fiche absorbée (aucun appel à
 * l'API mail) et sa fiche auteur sur beta.gouv.fr.
 */

// Lever cette erreur dans la transaction l'annule : l'aperçu exécute
// exactement la fusion, compte ce qu'elle déplace, puis revient en arrière.
class DryRunRollback extends Error {
  constructor(public readonly result: MemberMergeResult) {
    super("dry run");
  }
}

type UserColumn = keyof DB["users"];

// L'email principal emporte son statut : il décrit cette adresse-là.
const EXTRA_COLUMNS: Partial<Record<MemberMergeField, readonly UserColumn[]>> =
  {
    primary_email: [
      "primary_email_status",
      "primary_email_status_updated_at",
      "email_is_redirection",
    ],
  };

const updated = (r: { numUpdatedRows: bigint } | undefined) =>
  Number(r?.numUpdatedRows ?? 0);

const toStringList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];

async function countAttachments(
  trx: Kysely<DB>,
  { uuid, username }: { uuid: string; username: string },
): Promise<MemberMergeCounts> {
  const { rows } = await sql<Record<keyof MemberMergeCounts, string>>`
    SELECT
      (SELECT count(*) FROM missions WHERE user_id = ${uuid}) AS "missions",
      (SELECT count(*) FROM users_teams WHERE user_id = ${uuid}) AS "teams",
      (SELECT count(*) FROM user_events WHERE user_id = ${uuid}) AS "userEvents",
      (SELECT count(*) FROM dinum_emails WHERE user_id = ${uuid}) AS "dinumEmails",
      (SELECT count(*) FROM matrix_accounts WHERE user_id = ${uuid}) AS "matrixAccount",
      (SELECT count(*) FROM api_keys
        WHERE owner_user_id = ${uuid}
           OR created_by_user_id = ${uuid}
           OR revoked_by_user_id = ${uuid}) AS "apiKeys",
      (SELECT count(*) FROM service_accounts WHERE user_id = ${uuid}) AS "serviceAccounts",
      (SELECT count(*) FROM startups
        WHERE contact_incubator = ${uuid} OR contact_dinum = ${uuid}) AS "startupContacts",
      (SELECT count(*) FROM startups_files
        WHERE created_by = ${uuid} OR deleted_by = ${uuid}) AS "startupFiles",
      (SELECT count(*) FROM users_formations WHERE username = ${username}) AS "formations",
      (SELECT count(*) FROM badge_requests WHERE username = ${username}) AS "badgeRequests",
      (SELECT count(*) FROM events
        WHERE action_on_username = ${username}
           OR created_by_username = ${username}) AS "events"
  `.execute(trx);
  const row = rows[0];
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, Number(value)]),
  ) as MemberMergeCounts;
}

export async function mergeMembers(
  {
    keepUuid,
    absorbedUuid,
    adminUsername,
    choices = {},
    dryRun = false,
  }: {
    keepUuid: string;
    absorbedUuid: string;
    adminUsername: string;
    choices?: MemberMergeChoices;
    dryRun?: boolean;
  },
  db: Kysely<DB> = database,
): Promise<MemberMergeResult> {
  if (keepUuid === absorbedUuid) {
    throw new ValidationError("Choisis deux fiches différentes.");
  }
  try {
    return await db.transaction().execute(async (trx) => {
      const users = await trx
        .selectFrom("users")
        .select([
          "uuid",
          "username",
          "fullname",
          "role",
          "domaine",
          "competences",
          "bio",
          "link",
          "github",
          "primary_email",
          "primary_email_status",
          "primary_email_status_updated_at",
          "email_is_redirection",
          "secondary_email",
          "communication_email",
          "gender",
          "legal_status",
          "average_nb_of_days",
          "workplace_insee_code",
          "osm_city",
          "member_type",
        ])
        .where("uuid", "in", [keepUuid, absorbedUuid])
        .forUpdate()
        .execute();
      const missionEnds = await trx
        .selectFrom("missions")
        .select(["user_id", (eb) => eb.fn.max("end").as("last_end")])
        .where("user_id", "in", [keepUuid, absorbedUuid])
        .groupBy("user_id")
        .execute();
      const rowOf = (uuid: string) => users.find((u) => u.uuid === uuid);
      const side = (uuid: string): MemberMergeSide | undefined => {
        const user = rowOf(uuid);
        if (!user) return undefined;
        const end = missionEnds.find((m) => m.user_id === uuid)?.last_end;
        const profile: MemberMergeProfile = {
          fullname: user.fullname,
          role: user.role,
          domaine: user.domaine,
          competences: toStringList(user.competences),
          bio: user.bio,
          link: user.link,
          github: user.github,
          primary_email: user.primary_email,
          secondary_email: user.secondary_email,
          communication_email: user.communication_email,
          gender: user.gender,
          legal_status: user.legal_status,
          average_nb_of_days: user.average_nb_of_days,
          workplace_insee_code: user.workplace_insee_code,
          osm_city: user.osm_city,
          member_type: user.member_type,
          photo_url: null,
        };
        return {
          uuid: user.uuid,
          username: user.username,
          fullname: user.fullname,
          primary_email: user.primary_email,
          secondary_email: user.secondary_email,
          last_mission_end: end ? new Date(end) : null,
          profile,
        };
      };
      const keep = side(keepUuid);
      const absorbed = side(absorbedUuid);
      const absorbedRow = rowOf(absorbedUuid);
      if (!keep || !absorbed || !absorbedRow) {
        throw new NoDataError("Une des deux fiches n'existe plus.");
      }
      if (absorbed.username === adminUsername) {
        throw new ValidationError(
          "Tu ne peux pas absorber ta propre fiche : garde-la et absorbe l'autre.",
        );
      }

      const before = {
        keep: await countAttachments(trx, keep),
        absorbed: await countAttachments(trx, absorbed),
      };
      const absorbedMissionIds = new Set(
        (
          await trx
            .selectFrom("missions")
            .select("uuid")
            .where("user_id", "=", absorbed.uuid)
            .execute()
        ).map((m) => m.uuid),
      );
      const keptTeamIds = new Set(
        (
          await trx
            .selectFrom("users_teams")
            .select("team_id")
            .where("user_id", "=", keep.uuid)
            .execute()
        ).map((t) => t.team_id),
      );

      const counts: MemberMergeCounts = {
        missions: updated(
          await trx
            .updateTable("missions")
            .set({ user_id: keep.uuid })
            .where("user_id", "=", absorbed.uuid)
            .executeTakeFirst(),
        ),
        // Une équipe ou une étape déjà présente sur la fiche gardée n'est pas
        // dupliquée (contraintes uniques) : la ligne de la fiche absorbée part
        // avec elle, en cascade.
        teams: updated(
          await trx
            .updateTable("users_teams")
            .set({ user_id: keep.uuid })
            .where("user_id", "=", absorbed.uuid)
            .where("team_id", "not in", (eb) =>
              eb
                .selectFrom("users_teams as kept")
                .select("kept.team_id")
                .where("kept.user_id", "=", keep.uuid),
            )
            .executeTakeFirst(),
        ),
        userEvents: updated(
          await trx
            .updateTable("user_events")
            .set({ user_id: keep.uuid })
            .where("user_id", "=", absorbed.uuid)
            .where("field_id", "not in", (eb) =>
              eb
                .selectFrom("user_events as kept")
                .select("kept.field_id")
                .where("kept.user_id", "=", keep.uuid),
            )
            .executeTakeFirst(),
        ),
        dinumEmails: updated(
          await trx
            .updateTable("dinum_emails")
            .set({ user_id: keep.uuid })
            .where("user_id", "=", absorbed.uuid)
            .executeTakeFirst(),
        ),
        // Un seul compte Tchap par fiche : celui de la fiche gardée l'emporte.
        matrixAccount: updated(
          await trx
            .updateTable("matrix_accounts")
            .set({ user_id: keep.uuid, updated_at: new Date() })
            .where("user_id", "=", absorbed.uuid)
            .where((eb) =>
              eb.not(
                eb.exists(
                  eb
                    .selectFrom("matrix_accounts as kept")
                    .select("kept.id")
                    .where("kept.user_id", "=", keep.uuid),
                ),
              ),
            )
            .executeTakeFirst(),
        ),
        apiKeys: 0,
        // Un compte de service d'un type déjà présent sur la fiche gardée
        // n'est pas déplacé : le code lit un seul compte par type et par fiche.
        serviceAccounts: updated(
          await trx
            .updateTable("service_accounts")
            .set({ user_id: keep.uuid })
            .where("user_id", "=", absorbed.uuid)
            .where("account_type", "not in", (eb) =>
              eb
                .selectFrom("service_accounts as kept")
                .select("kept.account_type")
                .where("kept.user_id", "=", keep.uuid),
            )
            .executeTakeFirst(),
        ),
        startupContacts: 0,
        startupFiles: 0,
        formations: 0,
        badgeRequests: updated(
          await trx
            .updateTable("badge_requests")
            .set({ username: keep.username })
            .where("username", "=", absorbed.username)
            .executeTakeFirst(),
        ),
        events: 0,
      };

      // created_by_user_id est en ON DELETE RESTRICT et owner_user_id en
      // CASCADE : sans ces mises à jour, la suppression échoue ou emporte les
      // clefs.
      for (const column of [
        "owner_user_id",
        "created_by_user_id",
        "revoked_by_user_id",
      ] as const) {
        counts.apiKeys += updated(
          await trx
            .updateTable("api_keys")
            .set({ [column]: keep.uuid })
            .where(column, "=", absorbed.uuid)
            .executeTakeFirst(),
        );
      }

      // Clefs étrangères sans ON DELETE : la suppression échouerait.
      for (const column of ["contact_incubator", "contact_dinum"] as const) {
        counts.startupContacts += updated(
          await trx
            .updateTable("startups")
            .set({ [column]: keep.uuid })
            .where(column, "=", absorbed.uuid)
            .executeTakeFirst(),
        );
      }

      for (const column of ["created_by", "deleted_by"] as const) {
        counts.startupFiles += updated(
          await trx
            .updateTable("startups_files")
            .set({ [column]: keep.uuid })
            .where(column, "=", absorbed.uuid)
            .executeTakeFirst(),
        );
      }

      // users_formations référence users.username sans ON DELETE : on déplace
      // les inscriptions absentes de la fiche gardée et on supprime le reste.
      counts.formations = updated(
        await trx
          .updateTable("users_formations")
          .set({ username: keep.username })
          .where("username", "=", absorbed.username)
          .where((eb) =>
            eb.or([
              eb("formation_id", "is", null),
              eb(
                "formation_id",
                "not in",
                eb
                  .selectFrom("users_formations as kept")
                  .select("kept.formation_id")
                  .where("kept.username", "=", keep.username)
                  .where("kept.formation_id", "is not", null)
                  .$narrowType<{ formation_id: string }>(),
              ),
            ]),
          )
          .executeTakeFirst(),
      );
      await trx
        .deleteFrom("users_formations")
        .where("username", "=", absorbed.username)
        .execute();

      // L'historique de la fiche absorbée s'affiche désormais sur la fiche
      // gardée.
      for (const column of [
        "action_on_username",
        "created_by_username",
      ] as const) {
        counts.events += updated(
          await trx
            .updateTable("events")
            .set({ [column]: keep.username })
            .where(column, "=", absorbed.username)
            .executeTakeFirst(),
        );
      }

      // Connexions de la fiche absorbée : rattachées à son username, elles
      // n'ont plus de sens. Le cache Mattermost se reconstruit seul.
      await trx
        .deleteFrom("sessions")
        .where("userId", "=", absorbed.username)
        .execute();
      await trx
        .deleteFrom("accounts")
        .where("userId", "=", absorbed.username)
        .execute();
      await trx
        .deleteFrom("mattermost_member_infos")
        .where("username", "=", absorbed.username)
        .execute();

      // Le reste (équipes, étapes, Tchap, comptes de service en doublon)
      // part en cascade.
      await trx.deleteFrom("users").where("uuid", "=", absorbed.uuid).execute();

      // Les champs choisis sur la fiche absorbée, une fois celle-ci supprimée.
      // La photo n'est pas en base : seul son choix est journalisé ici.
      const fieldsFromAbsorbed = MEMBER_MERGE_FIELDS.filter(
        (field) =>
          choices[field] === "absorbed" &&
          (field === "photo" ||
            memberMergeFieldDiffers(keep.profile, absorbed.profile, field)),
      );
      const updates: Record<string, unknown> = {};
      for (const field of fieldsFromAbsorbed) {
        if (field === "photo") continue;
        for (const column of [
          ...(MEMBER_MERGE_FIELD_KEYS[field] as readonly UserColumn[]),
          ...(EXTRA_COLUMNS[field] ?? []),
        ]) {
          updates[column] = absorbedRow[column as keyof typeof absorbedRow];
        }
      }
      if ("competences" in updates) {
        // Colonne json : un tableau JS serait envoyé comme un tableau Postgres.
        updates.competences =
          absorbedRow.competences === null
            ? null
            : JSON.stringify(absorbedRow.competences);
      }
      if (Object.keys(updates).length) {
        await trx
          .updateTable("users")
          .set({ ...updates, updated_at: new Date() } as Updateable<
            DB["users"]
          >)
          .where("uuid", "=", keep.uuid)
          .execute();
      }

      const after = await countAttachments(trx, keep);
      const missions = await trx
        .selectFrom("missions")
        .leftJoin(
          "missions_startups",
          "missions_startups.mission_id",
          "missions.uuid",
        )
        .leftJoin("startups", "startups.uuid", "missions_startups.startup_id")
        .select([
          "missions.uuid",
          "missions.start",
          "missions.end",
          "missions.is_hidden",
          sql<
            string[]
          >`COALESCE(ARRAY_AGG(startups.name ORDER BY startups.name) FILTER (WHERE startups.name IS NOT NULL), '{}')`.as(
            "startups",
          ),
        ])
        .where("missions.user_id", "=", keep.uuid)
        .groupBy([
          "missions.uuid",
          "missions.start",
          "missions.end",
          "missions.is_hidden",
        ])
        .orderBy("missions.start", "desc")
        .execute();
      const teams = await trx
        .selectFrom("users_teams")
        .innerJoin("teams", "teams.uuid", "users_teams.team_id")
        .leftJoin("incubators", "incubators.uuid", "teams.incubator_id")
        .select([
          "teams.uuid",
          "teams.name",
          "teams.incubator_id",
          "incubators.title as incubator_title",
        ])
        .where("users_teams.user_id", "=", keep.uuid)
        .orderBy("teams.name")
        .execute();

      const result: MemberMergeResult = {
        keep,
        absorbed,
        counts,
        before,
        after,
        missions: missions.map((m) => ({
          uuid: m.uuid,
          startups: m.startups,
          start: new Date(m.start),
          end: m.end ? new Date(m.end) : null,
          is_hidden: m.is_hidden,
          from_absorbed: absorbedMissionIds.has(m.uuid),
        })),
        teams: teams.map((t) => ({
          ...t,
          from_absorbed: !keptTeamIds.has(t.uuid),
        })),
        fieldsFromAbsorbed,
      };

      await addEvent(
        {
          action_code: EventCode.MEMBER_MERGED,
          created_by_username: adminUsername,
          action_on_username: keep.username,
          action_metadata: {
            value: {
              absorbed_username: absorbed.username,
              absorbed_uuid: absorbed.uuid,
              absorbed_fullname: absorbed.fullname,
              absorbed_primary_email: absorbed.primary_email,
              counts,
              fields_from_absorbed: fieldsFromAbsorbed,
            },
          },
        },
        trx,
      );

      if (dryRun) throw new DryRunRollback(result);
      return result;
    });
  } catch (e) {
    if (e instanceof DryRunRollback) return e.result;
    throw e;
  }
}
