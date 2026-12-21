import { describe, expect, it } from "vitest";
import { cleanCode, inviteLink, passwordProblem, prettyCode } from "./team.js";

describe("invite codes", () => {
  it("accepts codes typed with spaces, dashes or small letters", () => {
    expect(cleanCode(" abcde-fghjk ")).toBe("ABCDEFGHJK");
  });
  it("refuses look-alike letters and wrong lengths", () => {
    expect(cleanCode("ABCDEFGHI0")).toBe("");
    expect(cleanCode("ABCDE")).toBe("");
    expect(cleanCode("<script>xx")).toBe("");
  });
  it("makes a link and an easy-to-read code", () => {
    expect(inviteLink("ABCDEFGHJK", "https://nirmaan.example")).toBe("https://nirmaan.example/join/ABCDEFGHJK");
    expect(prettyCode("ABCDEFGHJK")).toBe("ABCDE-FGHJK");
  });
});

describe("new password rules", () => {
  it("explains what is wrong", () => {
    expect(passwordProblem("short1", "short1")).toMatch(/8 characters/);
    expect(passwordProblem("onlyletters", "onlyletters")).toMatch(/number/);
    expect(passwordProblem("goodpass1", "goodpass2")).toMatch(/not the same/);
    expect(passwordProblem("goodpass1", "goodpass1")).toBe("");
  });
});
