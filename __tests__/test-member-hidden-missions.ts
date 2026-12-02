import { addMonths } from "date-fns";
import { expect } from "chai";
import * as nextAuth from "next-auth/next";
import proxyquire from "proxyquire";
import sinon from "sinon";

import { createData, deleteData } from "./utils/fakeData";
import { testUsers } from "./utils/users-data";
import { updateMember } from "@/app/api/member/updateMember";
import { db } from "@/lib/kysely";
import { getUserBasicInfo } from "@/lib/kysely/queries/users";
import { memberBaseInfoToModel } from "@/models/mapper";

const userUuid = async (username: string) =>
  (
    await db
      .selectFrom("users")
      .select("uuid")
      .where("username", "=", username)
      .executeTakeFirstOrThrow()
  ).uuid;

const loadMember = async (username: string) =>
  memberBaseInfoToModel((await getUserBasicInfo({ username }))!);

describe("missions masquées (base de données)", () => {
  beforeEach(async () => {
    await createData(testUsers);
  });

  afterEach(async () => {
    sinon.restore();
    await deleteData(testUsers);
  });

  it("une mission est visible par défaut", async () => {
    const member = await loadMember("membre.actif");
    expect(member.missions.length).to.be.greaterThan(0);
    member.missions.forEach((m) => expect(m.is_hidden).to.equal(false));
  });

  it("la fiche complète enregistre et relit is_hidden", async () => {
    const member = await loadMember("membre.actif");
    const [first, ...rest] = member.missions;

    await updateMember(
      {
        ...member,
        missions: [{ ...first, is_hidden: true }, ...rest],
      } as any,
      member.uuid,
      {},
      "membre.actif",
    );

    const reloaded = await loadMember("membre.actif");
    expect(reloaded.missions.find((m) => m.uuid === first.uuid)?.is_hidden).to
      .be.true;

    await updateMember(
      {
        ...reloaded,
        missions: reloaded.missions.map((m) => ({ ...m, is_hidden: false })),
      } as any,
      member.uuid,
      {},
      "membre.actif",
    );
    const shown = await loadMember("membre.actif");
    shown.missions.forEach((m) => expect(m.is_hidden).to.equal(false));
  });

  it("l'écran des missions seules ne peut pas créer de mission masquée", async () => {
    sinon.stub(nextAuth, "getServerSession").resolves({
      user: {
        id: "membre.actif",
        uuid: await userUuid("membre.actif"),
        isAdmin: false,
      },
    } as any);
    const { safeUpdateMemberMissions } = proxyquire(
      "@/app/api/member/actions",
      { "next/cache": { revalidatePath: sinon.stub() } },
    );
    const self = await userUuid("membre.actif");

    const res = await safeUpdateMemberMissions({
      memberUuid: self,
      missions: [
        {
          start: new Date(),
          end: addMonths(new Date(), 3),
          status: "independent",
          employer: "employeur-test-masquage",
          startups: [],
          is_hidden: true,
        },
      ],
    });

    expect(res.success).to.equal(true);
    const created = await db
      .selectFrom("missions")
      .select("is_hidden")
      .where("user_id", "=", self)
      .where("employer", "=", "employeur-test-masquage")
      .execute();
    expect(created.map((m) => m.is_hidden)).to.deep.equal([false]);
  });
});
