import { expect } from "chai";
import proxyquire from "proxyquire";
import sinon from "sinon";

const subject = {
  uuid: "session-user-uuid",
  username: "session.user",
  isAdmin: false,
};

const chain = (result: unknown) => {
  const builder: Record<string, sinon.SinonStub> = {};
  for (const method of ["select", "where", "limit"]) {
    builder[method] = sinon.stub().returns(builder);
  }
  builder.executeTakeFirst = sinon.stub().resolves(result);
  return builder;
};

describe("image actions authorization", () => {
  let actions: typeof import("../src/lib/actions/image");
  let canEditStartupInfo: sinon.SinonStub;
  let canEditIncubator: sinon.SinonStub;
  let creatorEvent: ReturnType<typeof chain>;
  let getPutSignedUrl: sinon.SinonStub;
  let deleteImage: sinon.SinonStub;

  beforeEach(() => {
    canEditStartupInfo = sinon.stub().resolves(false);
    canEditIncubator = sinon.stub().resolves(false);
    creatorEvent = chain(undefined);
    getPutSignedUrl = sinon.stub().resolves("https://s3.example/signed");
    deleteImage = sinon.stub().resolves();
    actions = proxyquire("../src/lib/actions/image", {
      "next/cache": { revalidatePath: sinon.stub() },
      "@/lib/authorization/subject": {
        getAuthSubject: sinon.stub().resolves(subject),
      },
      "@/lib/authorization/startup": { canEditStartupInfo },
      "@/lib/authorization/incubator": { canEditIncubator },
      "@/lib/authorization/member": {
        canEditMemberFullInfo: sinon.stub().resolves(false),
      },
      "@/lib/kysely": {
        db: { selectFrom: sinon.stub().returns(creatorEvent) },
      },
      "@/lib/kysely/queries": {
        getStartup: sinon
          .stub()
          .callsFake(async ({ ghid }) =>
            ghid === "startup-a" ? { uuid: "startup-a-uuid" } : undefined,
          ),
      },
      "@/lib/kysely/queries/incubators": {
        getIncubatorByGhid: sinon
          .stub()
          .callsFake(async (ghid) =>
            ghid === "incub-a" ? { uuid: "incub-a-uuid" } : undefined,
          ),
      },
      "@/lib/kysely/queries/users": {
        getUserBasicInfo: sinon.stub().resolves(undefined),
      },
      "@/lib/s3": {
        getPutSignedUrl,
        deleteImage,
        isS3Available: () => true,
      },
    });
  });

  afterEach(() => sinon.restore());

  const startupUpload = {
    fileObjIdentifier: "startup-a",
    fileRelativeObjType: "startup" as const,
    fileIdentifier: "hero" as const,
    fileType: "image/jpeg" as const,
  };

  it("refuses a startup image upload to a member outside the product", async () => {
    const res = await actions.getSignedUrl(startupUpload);
    expect(res.success).to.be.false;
    expect(canEditStartupInfo.calledOnceWith(subject, "startup-a-uuid")).to.be
      .true;
    expect(getPutSignedUrl.notCalled).to.be.true;
  });

  it("signs a startup image upload for a member who can edit the product", async () => {
    canEditStartupInfo.resolves(true);
    const res = await actions.getSignedUrl(startupUpload);
    expect(res.success).to.be.true;
    expect(getPutSignedUrl.calledOnce).to.be.true;
  });

  it("signs a startup image upload for the startup's creator", async () => {
    creatorEvent.executeTakeFirst.resolves({ id: "event-id" });
    const res = await actions.getSignedUrl(startupUpload);
    expect(res.success).to.be.true;
  });

  it("refuses an image upload for an unknown startup", async () => {
    const res = await actions.getSignedUrl({
      ...startupUpload,
      fileObjIdentifier: "unknown",
    });
    expect(res.success).to.be.false;
    expect(getPutSignedUrl.notCalled).to.be.true;
  });

  it("refuses to delete an incubator logo to a member outside its team", async () => {
    const res = await actions.deleteImage({
      fileObjIdentifier: "incub-a",
      fileRelativeObjType: "incubator",
      fileIdentifier: "logo",
    });
    expect(res.success).to.be.false;
    expect(canEditIncubator.calledOnceWith(subject, "incub-a-uuid")).to.be.true;
    expect(deleteImage.notCalled).to.be.true;
  });

  it("deletes an incubator logo for a member of its team", async () => {
    canEditIncubator.resolves(true);
    const res = await actions.deleteImage({
      fileObjIdentifier: "incub-a",
      fileRelativeObjType: "incubator",
      fileIdentifier: "logo",
    });
    expect(res.success).to.be.true;
    expect(deleteImage.calledOnce).to.be.true;
  });

  it("refuses a content type other than JPEG", async () => {
    canEditStartupInfo.resolves(true);
    const res = await actions.getSignedUrl({
      ...startupUpload,
      fileType: "text/html" as never,
    });
    expect(res.success).to.be.false;
    expect(getPutSignedUrl.notCalled).to.be.true;
  });
});
