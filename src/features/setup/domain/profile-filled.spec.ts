import { describe, expect, it } from "vitest";
import { isProfileFilled } from "#setup/domain/profile-filled.ts";


describe("isProfileFilled()", () => {
  it("should accept a profile someone has filled in", () => {
    expect(isProfileFilled("Alex Doe", "alex@gmail.com")).toBe(true);
  });

  it("should refuse the example name the template ships with", () => {
    expect(isProfileFilled("Jane Doe", "alex@gmail.com")).toBe(false);
  });

  it("should refuse an example address, whatever the name is", () => {
    expect(isProfileFilled("Alex Doe", "alex@example.com")).toBe(false);
  });

  it("should refuse a profile with no name at all", () => {
    expect(isProfileFilled("", "alex@gmail.com")).toBe(false);
  });

  it("should refuse the template as it ships", () => {
    expect(isProfileFilled("Jane Doe", "jane@example.com")).toBe(false);
  });

  it("should accept a name that merely contains the example one", () => {
    expect(isProfileFilled("Jane Doerksen", "jane@gmail.com")).toBe(true);
  });

  it("should accept an address that merely mentions the example host", () => {
    expect(isProfileFilled("Alex Doe", "alex@example.com.co")).toBe(true);
  });

  it("should accept a profile with a name but no address yet", () => {
    expect(isProfileFilled("Alex Doe", "")).toBe(true);
  });
});
