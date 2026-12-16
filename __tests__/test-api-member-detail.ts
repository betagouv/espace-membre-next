import { expect } from "chai";
import { subDays } from "date-fns";

import { apiRequest, createTestApiKey, deleteTestApiKey } from "./utils/apiKey";
import { createData, deleteData, FakeDataInterface } from "./utils/fakeData";
import { GET } from "@/app/api/v1/members/[id]/route";
import { db } from "@/lib/kysely";
import { CommunicationEmailCode, Domaine } from "@/models/member";

// La fiche detaillee /api/v1/members/{username} est le successeur formalise
// de l'ancienne route /member/{username}. On verifie son contrat sur les points
// ajustes lors de la revue : missions[].startups en { uuid, ghid }, isCurrent
// correct pour une mission sans date de fin, et exposition assumee de la PII.
const testData: FakeDataInterface = {
  matrix_accounts: [{"user_id": "b60a8ae2-65d4-4259-aef2-bb5e3a1747c0", "matrix_id": "@test-detail:test.org"}],
  incubators: [{ ghid: "test-detail-incub", title: "Test Detail Incubateur" }],
  startups: [
    {
      ghid: "test-detail-startup",
      name: "Test Detail Startup",
      incubator: "test-detail-incub",
    },
  ],
  users: [
    {
      uuid: "b60a8ae2-65d4-4259-aef2-bb5e3a1747c0",
      username: "test-detail-member",
      role: "Developpeuse",
      domaine: Domaine.DEVELOPPEMENT,
      // La mission (sans date de fin) est inseree directement en before : le
      // helper fakeData impose un end, or c'est justement le cas end=null qu'on
      // veut couvrir.
      missions: [],
    },
  ],
};

// La route ne lit pas la requete : un objet vide suffit.
// Les routes v1 passent par withApiV1 : une VRAIE clef est inseree en base et
// le jeton voyage en Bearer, donc le test traverse aussi le perimetre.
let apiKey: { token: string; uuid: string };
const makeReq = (search = "") =>
  apiRequest(
    apiKey.token,
    `http://localhost:3000/api/v1/resource${search ? `?${search}` : ""}`,
  );

describe("GET /api/v1/members/[username]", () => {
  before(async () => {
    apiKey = await createTestApiKey({ scopes: ["members:read"] });
    await createData(testData);
    const user = await db
      .selectFrom("users")
      .select("uuid")
      .where("username", "=", "test-detail-member")
      .executeTakeFirstOrThrow();
    const startup = await db
      .selectFrom("startups")
      .select("uuid")
      .where("ghid", "=", "test-detail-startup")
      .executeTakeFirstOrThrow();
    const mission = await db
      .insertInto("missions")
      .values({ start: subDays(new Date(), 30), end: null, user_id: user.uuid })
      .returningAll()
      .executeTakeFirstOrThrow();
    await db
      .insertInto("missions_startups")
      .values({ mission_id: mission.uuid, startup_id: startup.uuid })
      .execute();
    const matrixAccount = testData.matrix_accounts?.find(
      (account) => account.user_id === user.uuid,
    );
    if (!matrixAccount?.matrix_id) {
      throw new Error("Compte Matrix de test introuvable");
    }
    await db
      .insertInto("matrix_accounts")
      .values({ user_id: user.uuid, matrix_id: matrixAccount.matrix_id })
      .execute();
  });

  after(async () => {
    await deleteTestApiKey(apiKey.uuid);
    await deleteData(testData);
  });

  it("renvoie 404 pour un membre inconnu", async () => {
    const res = await GET(makeReq(), {
      params: Promise.resolve({ id: "membre-inexistant" }),
    });
    expect(res.status).to.equal(404);
  });

  it("expose les startups de mission en { uuid, ghid }", async () => {
    const res = await GET(makeReq(), {
      params: Promise.resolve({ id: "test-detail-member" }),
    });
    expect(res.status).to.equal(200);
    const body = (await res.json()).data;

    expect(body.missions).to.have.length(1);
    const missionStartups = body.missions[0].startups;
    expect(missionStartups).to.have.length(1);
    expect(missionStartups[0].ghid).to.equal("test-detail-startup");
    expect(missionStartups[0].uuid).to.be.a("string");
  });

  it("isCurrent vaut true pour une mission sans date de fin", async () => {
    const res = await GET(makeReq(), {
      params: Promise.resolve({ id: "test-detail-member" }),
    });
    const body = (await res.json()).data;
    const startup = body.startups.find(
      (s: { ghid: string | null }) => s.ghid === "test-detail-startup",
    );
    expect(startup, "startup presente").to.exist;
    expect(startup.isCurrent).to.equal(true);
  });

  it("expose la fiche detaillee (PII assumee : role, domaine, avatar, isActive, matrix_id)", async () => {
    const res = await GET(makeReq(), {
      params: Promise.resolve({ id: "test-detail-member" }),
    });
    const body = (await res.json()).data;
    expect(body).to.have.property("role");
    expect(body).to.have.property("domaine");
    expect(body).to.have.property("avatar");
    expect(body).to.have.property("matrix_id");
    expect(body.matrix_id).to.equal("@test-detail:test.org");
    expect(body).to.have.property("isActive");
    expect(body.communication_email).to.equal(CommunicationEmailCode.PRIMARY);
    expect(body.role).to.equal("Developpeuse");
    expect(body.domaine).to.equal(Domaine.DEVELOPPEMENT);
  });
});
