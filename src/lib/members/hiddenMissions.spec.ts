import { expect } from "chai";
import proxyquire from "proxyquire";
import sinon from "sinon";

describe("missions masquées", () => {
  let canEditMemberFullInfoStub: sinon.SinonStub;
  let mod: typeof import("./hiddenMissions");

  beforeEach(() => {
    canEditMemberFullInfoStub = sinon.stub().resolves(false);
    mod = proxyquire.noCallThru().load("./hiddenMissions", {
      "@/lib/authorization/member": {
        canEditMemberFullInfo: canEditMemberFullInfoStub,
      },
    });
  });

  afterEach(() => sinon.restore());

  describe("canSeeHiddenMissions", () => {
    const sessionUser = { id: "other", uuid: "other-uuid", isAdmin: false };

    it("la personne voit toujours ses missions masquées", async () => {
      const result = await mod.canSeeHiddenMissions({
        isCurrentUser: true,
        memberUuid: "member-uuid",
        sessionUser: sessionUser as any,
      });
      expect(result).to.equal(true);
      expect(canEditMemberFullInfoStub.called).to.equal(false);
    });

    it("admins et équipes d'incubateur (canEditMemberFullInfo) les voient", async () => {
      canEditMemberFullInfoStub.resolves(true);
      const result = await mod.canSeeHiddenMissions({
        isCurrentUser: false,
        memberUuid: "member-uuid",
        sessionUser: sessionUser as any,
      });
      expect(result).to.equal(true);
      expect(canEditMemberFullInfoStub.firstCall.args[0]).to.deep.equal({
        memberUuid: "member-uuid",
        sessionUser,
      });
    });

    it("les autres membres ne les voient pas", async () => {
      const result = await mod.canSeeHiddenMissions({
        isCurrentUser: false,
        memberUuid: "member-uuid",
        sessionUser: sessionUser as any,
      });
      expect(result).to.equal(false);
    });
  });

  describe("withoutHiddenMissions", () => {
    const d = (s: string) => new Date(s);
    const visible = {
      start: d("2024-01-01"),
      end: d("2024-06-30"),
      startups: ["su-a"],
      is_hidden: false,
    };
    const hidden = {
      start: d("2025-01-01"),
      end: d("2025-12-31"),
      startups: ["su-b", "su-a"],
      is_hidden: true,
    };
    const startups = [
      { uuid: "su-a", name: "A", start: d("2024-01-01"), end: d("2024-06-30") },
      { uuid: "su-a", name: "A", start: d("2025-01-01"), end: d("2025-12-31") },
      { uuid: "su-b", name: "B", start: d("2025-01-01"), end: d("2025-12-31") },
    ];

    it("retire les missions masquées", () => {
      const result = mod.withoutHiddenMissions([visible, hidden], startups);
      expect(result.missions).to.deep.equal([visible]);
    });

    it("retire les produits qui ne viennent que d'une mission masquée", () => {
      const result = mod.withoutHiddenMissions([visible, hidden], startups);
      expect(result.startups.map((s) => s.uuid)).to.deep.equal([
        "su-a",
        "su-a",
      ]);
    });

    it("garde le produit d'une mission visible même si ses dates sont décalées (fuseau)", () => {
      // jsonArrayFrom renvoie minuit UTC, getUserStartups minuit heure de Paris
      const shifted = [
        {
          uuid: "su-a",
          name: "A",
          start: new Date("2023-12-31T23:00:00Z"),
          end: new Date("2024-06-29T22:00:00Z"),
        },
      ];
      const result = mod.withoutHiddenMissions([visible], shifted);
      expect(result.startups).to.deep.equal(shifted);
    });

    it("garde tout quand rien n'est masqué (is_hidden absent compris)", () => {
      const { is_hidden: _ignored, ...legacy } = hidden;
      const result = mod.withoutHiddenMissions([visible, legacy], startups);
      expect(result.missions).to.have.length(2);
      expect(result.startups).to.have.length(3);
    });
  });
});
