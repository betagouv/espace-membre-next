"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/authorization/subject";
import { UnwrapPromise, withErrorHandling } from "@/lib/error";
import { MemberMergeResult, mergeMembers } from "@/lib/members/mergeMembers";
import { routes } from "@/lib/routes";
import {
  copyImage,
  deleteImage,
  getAvatarUrl,
  isS3Available,
  memberAvatarKey,
} from "@/lib/s3";
import { MEMBER_MERGE_FIELDS } from "@/models/memberMerge";

const mergeInputSchema = z.object({
  keepUuid: z.string().uuid(),
  absorbedUuid: z.string().uuid(),
  choices: z
    .partialRecord(z.enum(MEMBER_MERGE_FIELDS), z.enum(["keep", "absorbed"]))
    .optional(),
});

type MergeInput = z.infer<typeof mergeInputSchema>;

/** La photo est sur S3, hors de la transaction : on la lit à part. */
async function withPhotos(result: MemberMergeResult) {
  if (!isS3Available()) return result;
  const [keepPhoto, absorbedPhoto] = await Promise.all([
    getAvatarUrl(result.keep.username),
    getAvatarUrl(result.absorbed.username),
  ]);
  return {
    ...result,
    keep: {
      ...result.keep,
      profile: { ...result.keep.profile, photo_url: keepPhoto ?? null },
    },
    absorbed: {
      ...result.absorbed,
      profile: {
        ...result.absorbed.profile,
        photo_url: absorbedPhoto ?? null,
      },
    },
  };
}

/** Exécute la fusion dans une transaction annulée : ce qui bougerait, rien de plus. */
async function previewMemberMerge(input: MergeInput) {
  const subject = await requireAdmin();
  const { keepUuid, absorbedUuid } = mergeInputSchema.parse(input);
  return withPhotos(
    await mergeMembers({
      keepUuid,
      absorbedUuid,
      adminUsername: subject.username,
      dryRun: true,
    }),
  );
}

async function mergeMembersAction(input: MergeInput) {
  const subject = await requireAdmin();
  const { keepUuid, absorbedUuid, choices } = mergeInputSchema.parse(input);
  const result = await mergeMembers({
    keepUuid,
    absorbedUuid,
    adminUsername: subject.username,
    choices,
  });

  // Photo choisie sur la fiche absorbée : elle remplace celle de la fiche
  // gardée, ou l'efface si la fiche absorbée n'en avait pas. La fusion en base
  // est déjà faite : un échec ici est signalé, pas levé.
  let photoCopyFailed = false;
  if (choices?.photo === "absorbed") {
    const keepKey = memberAvatarKey(result.keep.username);
    try {
      const copied = await copyImage(
        memberAvatarKey(result.absorbed.username),
        keepKey,
      );
      if (!copied) await deleteImage(keepKey);
    } catch (error) {
      console.error("Fusion de fiches : photo non reprise", error);
      photoCopyFailed = true;
    }
    revalidatePath(`/api/member/${result.keep.username}/image`);
  }

  revalidatePath(routes.communityMember({ username: result.keep.username }));
  revalidatePath(
    routes.communityMember({ username: result.absorbed.username }),
  );
  revalidatePath(routes.community());
  return { ...result, photoCopyFailed };
}

export const safePreviewMemberMerge = withErrorHandling<
  UnwrapPromise<ReturnType<typeof previewMemberMerge>>,
  Parameters<typeof previewMemberMerge>
>(previewMemberMerge);

export const safeMergeMembers = withErrorHandling<
  UnwrapPromise<ReturnType<typeof mergeMembersAction>>,
  Parameters<typeof mergeMembersAction>
>(mergeMembersAction);
