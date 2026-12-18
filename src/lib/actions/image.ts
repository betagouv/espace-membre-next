"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getFileName } from "@/app/api/image/utils";
import { canEditIncubator } from "@/lib/authorization/incubator";
import { canEditMemberFullInfo } from "@/lib/authorization/member";
import { canEditStartupInfo } from "@/lib/authorization/startup";
import { AuthSubject, getAuthSubject } from "@/lib/authorization/subject";
import { db } from "@/lib/kysely";
import { getStartup } from "@/lib/kysely/queries";
import { getIncubatorByGhid } from "@/lib/kysely/queries/incubators";
import { getUserBasicInfo } from "@/lib/kysely/queries/users";
import { EventCode } from "@/models/actionEvent/actionEvent";
import {
  deleteImage as deleteImageFromS3,
  getPutSignedUrl,
  isS3Available,
} from "@/lib/s3";
import {
  AuthorizationError,
  BusinessError,
  withErrorHandling,
} from "@/lib/error";

const getSignedUrlSchema = z.object({
  fileObjIdentifier: z.string(),
  fileRelativeObjType: z.enum(["startup", "member", "incubator"]),
  fileType: z.enum(["image/jpeg"]),
  fileIdentifier: z.enum(["shot", "hero", "avatar", "logo"]),
  revalidateMemberImage: z.boolean().optional(),
});

const deleteImageSchema = z.object({
  fileObjIdentifier: z.string(),
  fileRelativeObjType: z.enum(["startup", "member", "incubator"]),
  fileIdentifier: z.enum(["shot", "hero", "avatar", "logo"]),
  revalidateMemberImage: z.boolean().optional(),
});

// La création d'une startup n'y rattache pas son auteur : sans ce cas, la
// personne qui vient de créer la fiche ne pourrait pas y joindre ses images.
async function isStartupCreator(
  username: string,
  startupUuid: string,
): Promise<boolean> {
  const event = await db
    .selectFrom("events")
    .select("id")
    .where("action_code", "=", EventCode.STARTUP_INFO_CREATED)
    .where("action_on_startup", "=", startupUuid)
    .where("created_by_username", "=", username)
    .limit(1)
    .executeTakeFirst();
  return !!event;
}

async function canEditImage(
  subject: AuthSubject,
  params: Pick<
    z.infer<typeof deleteImageSchema>,
    "fileObjIdentifier" | "fileRelativeObjType"
  >,
): Promise<boolean> {
  if (params.fileRelativeObjType === "incubator") {
    const incubator = await getIncubatorByGhid(params.fileObjIdentifier);
    return !!incubator && canEditIncubator(subject, incubator.uuid);
  }
  if (params.fileRelativeObjType === "startup") {
    const startup = await getStartup({ ghid: params.fileObjIdentifier });
    if (!startup) return false;
    if (await canEditStartupInfo(subject, startup.uuid)) return true;
    return isStartupCreator(subject.username, startup.uuid);
  }
  if (subject.username === params.fileObjIdentifier || subject.isAdmin) {
    return true;
  }
  const member = await getUserBasicInfo({ username: params.fileObjIdentifier });
  if (!member) return false;
  return canEditMemberFullInfo({
    memberUuid: member.uuid,
    sessionUser: subject,
  });
}

async function getSignedUrlAction(input: z.infer<typeof getSignedUrlSchema>) {
  const params = getSignedUrlSchema.parse(input);
  const subject = await getAuthSubject();
  if (!subject || !(await canEditImage(subject, params))) {
    throw new AuthorizationError();
  }
  if (!isS3Available()) {
    throw new BusinessError(
      "serviceUnavailable",
      "Le service de stockage d'images est momentanément indisponible.",
    );
  }

  const key = getFileName[params.fileRelativeObjType](
    params.fileObjIdentifier,
    params.fileIdentifier,
  );
  const signedUrl = await getPutSignedUrl(key, {
    contentType: params.fileType,
    expiresIn: 60,
  });

  if (params.revalidateMemberImage && params.fileRelativeObjType === "member") {
    revalidatePath(`/api/member/${params.fileObjIdentifier}/image`);
  }

  return { signedUrl };
}

async function deleteImageAction(input: z.infer<typeof deleteImageSchema>) {
  const params = deleteImageSchema.parse(input);
  const subject = await getAuthSubject();
  if (!subject || !(await canEditImage(subject, params))) {
    throw new AuthorizationError();
  }

  await deleteImageFromS3(
    getFileName[params.fileRelativeObjType](
      params.fileObjIdentifier,
      params.fileIdentifier,
    ),
  );

  if (params.revalidateMemberImage && params.fileRelativeObjType === "member") {
    revalidatePath(`/api/member/${params.fileObjIdentifier}/image`);
  }

  return { message: "Image deleted successfully" };
}

export const getSignedUrl = withErrorHandling(getSignedUrlAction);
export const deleteImage = withErrorHandling(deleteImageAction);
