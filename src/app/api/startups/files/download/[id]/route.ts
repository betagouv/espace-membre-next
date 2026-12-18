import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";

import { db } from "@/lib/kysely";
import { authOptions } from "@/lib/authoptions";
import {
  AuthorizationError,
  BusinessError,
  withHttpErrorHandling,
} from "@/lib/error";

async function getFileHandler(
  req: NextRequest,
  segmentData: { params: Promise<{ id: string }> },
) {
  const { id } = await segmentData.params;
  const session = await getServerSession(authOptions);
  if (!session || !session.user.id) {
    throw new AuthorizationError();
  }
  if (!id) {
    throw new BusinessError(
      "missingFileId",
      `Identifiant du fichier non fourni`,
    );
  }
  // todo: ensure user can download files here
  const file = await db
    .selectFrom("startups_files")
    .select(["filename", "base64"])
    .where("uuid", "=", id)
    .where("deleted_at", "is", null)
    .executeTakeFirstOrThrow();

  if (file.base64) {
    const decoded = file.base64.toString().split(",").slice(1).join(""); // remove base64 header
    const resp = Buffer.from(decoded, "base64");
    // Le contenu est déposé par les membres : servi en ligne sur l'origine de
    // l'application, un fichier HTML s'y exécuterait.
    return new Response(resp, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.filename ?? "fichier")}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  return new Response("404", { status: 404 });
}

export const GET = withHttpErrorHandling(getFileHandler);
