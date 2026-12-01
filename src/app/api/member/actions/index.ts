"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";

import { addEvent } from "@/lib/events";
import { db } from "@/lib/kysely";
import { createMission, updateMission } from "@/lib/kysely/queries/missions";
import { getUserBasicInfo } from "@/lib/kysely/queries/users";
import { EventCode } from "@/models/actionEvent/actionEvent";
import {
  updateMemberMissionsSchema,
  updateMemberMissionsSchemaType,
} from "@/models/actions/member";
import {
  memberBaseInfoToMemberPublicInfoModel,
  memberBaseInfoToModel,
} from "@/models/mapper";
import { CommunicationEmailCode } from "@/models/member";
import config from "@/server/config";
import {
  updateContactEmail,
  addContactsToMailingLists,
  removeContactsFromMailingList,
} from "@/server/config/email.config";
import { capitalizeWords, userInfos } from "@/lib/utils";
import { Contact, MAILING_LIST_TYPE } from "@/lib/email/email";
import { authOptions } from "@/lib/authoptions";
import {
  AuthorizationError,
  NoDataError,
  UnwrapPromise,
  ValidationError,
  withErrorHandling,
  BusinessError,
} from "@/lib/error";
import { getMemberMissionsRight } from "@/lib/authorization/member";
import { requireAuthSubject } from "@/lib/authorization/subject";
import { assertSecondaryEmailChangeAllowed } from "@/lib/auth/secondaryEmailGuard";

async function changeSecondaryEmailForUser(
  secondary_email: string,
  username: string,
): Promise<void> {
  const session = await getServerSession(authOptions);
  if (!session || !session.user.id) {
    throw new AuthorizationError();
  }
  if (
    !config.ESPACE_MEMBRE_ADMIN.includes(session.user.id) &&
    session.user.id != username
  ) {
    throw new AuthorizationError();
  }
  const user = await db
    .selectFrom("users")
    .select(["uuid", "secondary_email"])
    .where("username", "=", username)
    .executeTakeFirst();
  if (!user) {
    throw new NoDataError("Users not found");
  }
  await assertSecondaryEmailChangeAllowed({
    session,
    userUuid: user.uuid,
    currentEmail: user.secondary_email,
    newEmail: secondary_email,
  });
  await db
    .updateTable("users")
    .set({
      secondary_email,
    })
    .where("username", "=", username)
    .execute();
  addEvent({
    action_code: EventCode.MEMBER_SECONDARY_EMAIL_UPDATED,
    created_by_username: session.user.id,
    action_on_username: username,
    action_metadata: {
      value: secondary_email,
      old_value: user.secondary_email || "",
    },
  });
  revalidatePath("/account", "layout");
}

export async function updateCommunicationEmail(
  communication_email: CommunicationEmailCode,
) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user.id) {
    throw new AuthorizationError();
  }
  const dbUser = await db
    .selectFrom("users")
    .selectAll()
    .where("username", "=", session.user.id)
    .executeTakeFirst();
  if (!dbUser) {
    throw new AuthorizationError();
  }
  let previousCommunicationEmail = dbUser.communication_email;
  let hasBothEmailsSet = dbUser.primary_email && dbUser.secondary_email;
  // @todo send error when emails are not both set
  if (communication_email != previousCommunicationEmail && hasBothEmailsSet) {
    await db
      .updateTable("users")
      .set({
        communication_email,
      })
      .where("username", "=", session.user.id)
      .execute();
    await addEvent({
      action_code: EventCode.MEMBER_COMMUNICATION_EMAIL_UPDATE,
      created_by_username: session.user.id,
      action_on_username: session.user.id,
      action_metadata: {
        value: communication_email,
        old_value: dbUser
          ? (dbUser.communication_email as CommunicationEmailCode)
          : undefined,
      },
    });
    const newEmail =
      communication_email === CommunicationEmailCode.PRIMARY
        ? dbUser.primary_email
        : dbUser.secondary_email;
    const previousEmail =
      previousCommunicationEmail === CommunicationEmailCode.PRIMARY
        ? dbUser.primary_email
        : dbUser.secondary_email;
    await changeContactEmail(previousEmail, {
      email: newEmail as string,
      firstname: capitalizeWords(dbUser.username.split(".")[0]),
      lastname: capitalizeWords(dbUser.username.split(".")[1]),
    });
  }
}

async function changeContactEmail(
  previousEmail,
  contact: Contact,
): Promise<void> {
  if (config.FEATURE_SIB_USE_UPDATE_CONTACT_EMAIL) {
    await updateContactEmail({
      previousEmail,
      newEmail: contact.email,
    });
  } else {
    await addContactsToMailingLists({
      contacts: [contact],
      listTypes: [MAILING_LIST_TYPE.NEWSLETTER],
    });
    await removeContactsFromMailingList({
      emails: [previousEmail],
      listType: MAILING_LIST_TYPE.NEWSLETTER,
    });
  }
}

/**
 * Updates or creates missions for a member.
 *
 * For existing missions (with uuid): updates the end date and associated startups.
 * Users without canEditMember can only extend the end date, not shorten it.
 *
 * For new missions (without uuid): creates the mission with all provided data.
 *
 * @param updateMemberMissionsData - Contains memberUuid and an array of missions to update/create
 * @throws AuthorizationError - If user is not authenticated, or targets an active member without canEditMember
 * @throws NoDataError - If member or existing mission is not found
 * @throws ValidationError - If a user without canEditMember tries to shorten a mission's end date
 */
async function updateMemberMissions(
  updateMemberMissionsData: updateMemberMissionsSchemaType,
): Promise<void> {
  const subject = await requireAuthSubject();
  const missionData = updateMemberMissionsSchema.parse(
    updateMemberMissionsData,
  );
  const missions = missionData.missions;
  const memberUuid = missionData.memberUuid;
  const dbUser = await getUserBasicInfo({ uuid: memberUuid });
  if (!dbUser) {
    throw new NoDataError(`Impossible de trouver les données sur le membre`);
  }
  const previousInfo = memberBaseInfoToModel(dbUser);
  const right = await getMemberMissionsRight(subject, previousInfo);
  if (!right) {
    throw new AuthorizationError(
      "Seuls les admins, les équipes d'incubateur et les agents publics d'un produit commun peuvent modifier les missions d'un membre actif.",
    );
  }
  const canEditMember = right === "full";

  await db.transaction().execute(async (trx) => {
    for (const mission of missions) {
      if (mission.uuid) {
        const missionPreviousData = previousInfo?.missions.find(
          (m) => m.uuid === mission.uuid,
        );
        if (!missionPreviousData) {
          throw new NoDataError("La mission devrait déjà exister");
        }
        if (
          // n'autorise que les admins ou membres de l'incubateur à mettre une date inférieure
          !canEditMember &&
          (!mission.end ||
            !missionPreviousData.end ||
            mission.end < missionPreviousData.end)
        ) {
          throw new ValidationError(
            "Error: La nouvelle date de mission doit être supérieure à la précédente.",
          );
        }
        const { uuid, end } = mission;
        await updateMission(
          uuid,
          {
            end,
            user_id: memberUuid,
            startups: mission.startups,
          },
          trx,
        );
      } else {
        // Masquer une mission se fait depuis la fiche complete (la personne,
        // les admins, les equipes d'incubateur), pas depuis cet ecran.
        const { is_hidden: _isHidden, ...newMission } = mission;
        await createMission(
          {
            ...newMission,
            user_id: memberUuid,
            startups: mission.startups,
          },
          trx,
        );
      }
    }
  });
  revalidatePath("/community/[id]", "layout");
}

export async function manageSecondaryEmailForUser({
  username,
  secondaryEmail,
}: {
  username: string;
  secondaryEmail: string;
}) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user.id) {
    throw new AuthorizationError();
  }
  const isCurrentUser = session.user.id === username;

  const user = await userInfos({ username }, isCurrentUser);
  if (!isCurrentUser && !user.isExpired) {
    throw new BusinessError(
      `Le compte "${username}" n'est pas expiré, vous ne pouvez pas supprimer ce compte.`,
    );
  }

  if (
    user.authorizations.canChangeEmails ||
    config.ESPACE_MEMBRE_ADMIN.includes(session.user.id)
  ) {
    const user = await db
      .selectFrom("users")
      .select(["uuid", "secondary_email"])
      .where("username", "=", username)
      .executeTakeFirst();

    if (!user) {
      throw new BusinessError("Users not found");
    }

    await assertSecondaryEmailChangeAllowed({
      session,
      userUuid: user.uuid,
      currentEmail: user.secondary_email,
      newEmail: secondaryEmail,
    });

    await db
      .updateTable("users")
      .set({
        secondary_email: secondaryEmail,
      })
      .where("username", "=", username)
      .execute();

    await addEvent({
      action_code: EventCode.MEMBER_SECONDARY_EMAIL_UPDATED,
      created_by_username: session.user.id,
      action_on_username: username,
      action_metadata: {
        value: secondaryEmail,
        old_value: user.secondary_email || "",
      },
    });

    console.log(`${session.user.id} a mis à jour son adresse mail secondaire.`);
  }
}

export const safeUpdateMemberMissions = withErrorHandling(updateMemberMissions);

export const safeChangeSecondaryEmailForUser = withErrorHandling<
  UnwrapPromise<ReturnType<typeof changeSecondaryEmailForUser>>,
  Parameters<typeof changeSecondaryEmailForUser>
>(changeSecondaryEmailForUser);
export const safeUpdateCommunicationEmail = withErrorHandling<
  UnwrapPromise<ReturnType<typeof updateCommunicationEmail>>,
  Parameters<typeof updateCommunicationEmail>
>(updateCommunicationEmail);
export const safeManageSecondaryEmailForUser = withErrorHandling<
  UnwrapPromise<ReturnType<typeof manageSecondaryEmailForUser>>,
  Parameters<typeof manageSecondaryEmailForUser>
>(manageSecondaryEmailForUser);
