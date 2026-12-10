import { expect } from "chai";

import {
  MemberMergeProfile,
  defaultMemberMergeChoices,
  memberMergeFieldDiffers,
  memberMergeFieldText,
  mergedMemberProfile,
} from "@/models/memberMerge";

const profile = (
  overrides: Partial<MemberMergeProfile> = {},
): MemberMergeProfile => ({
  fullname: "Camille Lefèvre",
  role: "Développeuse",
  domaine: "Développement",
  competences: [],
  bio: null,
  link: null,
  github: null,
  primary_email: "camille.lefevre@beta.gouv.fr",
  secondary_email: null,
  communication_email: "primary",
  gender: "female",
  legal_status: null,
  average_nb_of_days: null,
  workplace_insee_code: null,
  osm_city: null,
  member_type: null,
  photo_url: null,
  ...overrides,
});

describe("memberMerge", () => {
  it("shows readable values and null for empty ones", () => {
    const p = profile({
      competences: ["React", "TypeScript"],
      bio: "   ",
      average_nb_of_days: 4,
      osm_city: "Montréal",
    });
    expect(memberMergeFieldText(p, "competences")).to.equal(
      "React, TypeScript",
    );
    expect(memberMergeFieldText(p, "bio")).to.equal(null);
    expect(memberMergeFieldText(p, "gender")).to.equal("Féminin");
    expect(memberMergeFieldText(p, "communication_email")).to.equal(
      "Email principal",
    );
    expect(memberMergeFieldText(p, "average_nb_of_days")).to.equal("4 jours");
    expect(memberMergeFieldText(p, "workplace")).to.equal("Montréal");
  });

  it("offers a photo choice as soon as one member has a photo", () => {
    const withPhoto = profile({ photo_url: "/api/member/a/image" });
    const otherPhoto = profile({ photo_url: "/api/member/b/image" });
    expect(memberMergeFieldDiffers(profile(), profile(), "photo")).to.equal(
      false,
    );
    expect(memberMergeFieldDiffers(withPhoto, profile(), "photo")).to.equal(
      true,
    );
    expect(memberMergeFieldDiffers(withPhoto, otherPhoto, "photo")).to.equal(
      true,
    );
  });

  it("keeps the kept member's value by default, unless it is empty", () => {
    const keep = profile({ role: "Dev back", bio: null, github: "keep" });
    const absorbed = profile({
      role: "Dev front",
      bio: "Une bio",
      github: null,
      photo_url: "/api/member/old/image",
    });
    expect(defaultMemberMergeChoices(keep, absorbed)).to.deep.equal({
      photo: "absorbed",
      role: "keep",
      bio: "absorbed",
      github: "keep",
    });
  });

  it("builds the merged profile, a field taking all its columns", () => {
    const keep = profile({ workplace_insee_code: "75056", role: "Dev back" });
    const absorbed = profile({
      workplace_insee_code: null,
      osm_city: "Montréal",
      role: "Dev front",
    });
    const merged = mergedMemberProfile(keep, absorbed, {
      workplace: "absorbed",
      role: "keep",
    });
    expect(merged).to.include({
      workplace_insee_code: null,
      osm_city: "Montréal",
      role: "Dev back",
    });
  });
});
