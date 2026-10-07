import { describe, expect, it } from "vitest";
import { toCvProfile } from "#application/domain/cv-profile.ts";


const identity = {
  name: "Alex Doe",
  location: "Tbilisi, Georgia",
  linkedin: "https://linkedin.com/in/alexdoe",
  email: "alex@example.com",
};

const profile = (
  fields: Record<string, unknown> = {},
  identityFields: Record<string, unknown> = {}
): unknown => ({ ...fields, identity: { ...identity, ...identityFields } });

describe("toCvProfile()", () => {
  it("should read the identity the CV is headed with", () => {
    expect(toCvProfile(profile()).identity).toEqual({ ...identity, languages: [] });
  });

  it("should read the education list", () => {
    expect(toCvProfile(profile({ education: ["BSc, Some University"] })).education).toEqual([
      "BSc, Some University",
    ]);
  });

  it("should read the certifications", () => {
    expect(toCvProfile(profile({ certifications: ["CKAD"] })).certifications).toEqual(["CKAD"]);
  });

  it("should read a side project with every field it can carry", () => {
    const project = {
      name: "Almost",
      period: "2026",
      link: "https://example.com",
      note: "public",
      bullets: ["Built it"],
      stack: "Angular",
    };

    expect(toCvProfile(profile({ projects: [project] })).projects).toEqual([project]);
  });

  it("should leave a side project's optional fields empty when the profile omits them", () => {
    expect(toCvProfile(profile({ projects: [{ name: "Almost" }] })).projects).toEqual([
      { name: "Almost", period: "", link: "", note: "", bullets: [], stack: "" },
    ]);
  });

  it("should drop a side project's link that is not https, as the bullets do", () => {
    const projects = [
      { name: "A", link: "http://a.io" },
      { name: "B", link: "javascript:alert(1)" },
      { name: "C", link: " https://c.io" },
      { name: "D", link: 42 },
    ];

    expect(toCvProfile(profile({ projects })).projects.map((project) => project.link)).toEqual([
      "",
      "",
      "",
      "",
    ]);
  });

  it("should drop a side project that has no name to head it", () => {
    const projects = [{ period: "2026" }, "just a string", { name: "Almost" }];

    expect(toCvProfile(profile({ projects })).projects.map((project) => project.name)).toEqual([
      "Almost",
    ]);
  });

  it("should read no side projects when the profile has none", () => {
    expect(toCvProfile(profile()).projects).toEqual([]);
  });

  it("should read no side projects when the key is not a list", () => {
    expect(toCvProfile(profile({ projects: { name: "Almost" } })).projects).toEqual([]);
  });

  it("should read the talks", () => {
    expect(toCvProfile(profile({ speaking: ["JSConf 2024"] })).speaking).toEqual(["JSConf 2024"]);
  });

  it("should read the languages as pairs", () => {
    const parsed = toCvProfile(
      profile({}, { languages: [{ lang: "English", level: "C1" }] })
    );

    expect(parsed.identity.languages).toEqual([{ lang: "English", level: "C1" }]);
  });

  it("should treat a missing certifications list as an empty one", () => {
    expect(toCvProfile(profile()).certifications).toEqual([]);
  });

  it("should treat a missing education list as an empty one", () => {
    expect(toCvProfile(profile()).education).toEqual([]);
  });

  it("should treat a missing speaking list as an empty one", () => {
    expect(toCvProfile(profile()).speaking).toEqual([]);
  });

  it("should treat a list written as a single value as no list at all", () => {
    expect(toCvProfile(profile({ education: "BSc" })).education).toEqual([]);
  });

  it("should read a language entry that names no level", () => {
    const parsed = toCvProfile(profile({}, { languages: [{ lang: "English" }] }));

    expect(parsed.identity.languages).toEqual([{ lang: "English", level: "" }]);
  });

  it("should read a language entry written as a bare string as an empty pair", () => {
    const parsed = toCvProfile(profile({}, { languages: ["English"] }));

    expect(parsed.identity.languages).toEqual([{ lang: "", level: "" }]);
  });

  it("should refuse a profile with no name, rather than render a CV headed by nothing", () => {
    expect(() => toCvProfile({ identity: { ...identity, name: undefined } })).toThrow(
      "profile.yaml is missing identity.name"
    );
  });

  it("should refuse a profile with no location", () => {
    expect(() => toCvProfile({ identity: { ...identity, location: undefined } })).toThrow(
      "profile.yaml is missing identity.location"
    );
  });

  it("should refuse a profile with no linkedin", () => {
    expect(() => toCvProfile({ identity: { ...identity, linkedin: undefined } })).toThrow(
      "profile.yaml is missing identity.linkedin"
    );
  });

  it("should refuse a profile with no email", () => {
    expect(() => toCvProfile({ identity: { ...identity, email: undefined } })).toThrow(
      "profile.yaml is missing identity.email"
    );
  });

  it("should name every missing field at once, so the file is fixed in one pass", () => {
    expect(() => toCvProfile({})).toThrow(
      "profile.yaml is missing identity.name, identity.location, identity.linkedin, identity.email"
    );
  });

  it("should refuse a name the YAML made a number", () => {
    expect(() => toCvProfile({ identity: { ...identity, name: 42 } })).toThrow(
      "profile.yaml is missing identity.name"
    );
  });

  it("should refuse a profile that is not a map at all", () => {
    expect(() => toCvProfile("just a string")).toThrow("profile.yaml is missing");
  });

  it("should refuse an empty file, which parses as no map", () => {
    expect(() => toCvProfile(null)).toThrow("profile.yaml is missing");
  });

  it("should accept an empty string as a stated value, since the user wrote it", () => {
    expect(toCvProfile({ identity: { ...identity, location: "" } }).identity.location).toBe("");
  });
});
