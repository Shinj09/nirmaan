import { describe, it, expect } from "vitest";
import { isSocialUrl, normalizeSocial } from "./social.js";

describe("normalizeSocial", () => {
  it("turns @names and plain names into full links", () => {
    expect(normalizeSocial("instagram", "@momo.house")).toBe("https://www.instagram.com/momo.house");
    expect(normalizeSocial("tiktok", "momohouse")).toBe("https://www.tiktok.com/@momohouse");
    expect(normalizeSocial("facebook", " momohouse ")).toBe("https://www.facebook.com/momohouse");
  });

  it("accepts pasted links, with or without https", () => {
    expect(normalizeSocial("facebook", "facebook.com/momohouse")).toBe("https://facebook.com/momohouse");
    expect(normalizeSocial("facebook", "http://m.facebook.com/momohouse")).toBe("https://m.facebook.com/momohouse");
    expect(normalizeSocial("instagram", "https://www.instagram.com/momo.house/")).toBe("https://www.instagram.com/momo.house/");
  });

  it("refuses links to other websites", () => {
    expect(normalizeSocial("facebook", "https://evil.example.com/momohouse")).toBe("");
    expect(normalizeSocial("facebook", "facebook.com.evil.example/x")).toBe("");
    expect(normalizeSocial("instagram", "https://www.facebook.com/momohouse")).toBe("");
    expect(normalizeSocial("instagram", "evil.com")).toBe("");
    expect(normalizeSocial("instagram", "")).toBe("");
    expect(normalizeSocial("youtube", "@x")).toBe("");
  });
});

describe("isSocialUrl", () => {
  it("allows only https links to the real site with a page path", () => {
    expect(isSocialUrl("tiktok", "https://www.tiktok.com/@shop")).toBe(true);
    expect(isSocialUrl("tiktok", "http://www.tiktok.com/@shop")).toBe(false);
    expect(isSocialUrl("tiktok", "https://www.tiktok.com/")).toBe(false);
    expect(isSocialUrl("facebook", "javascript:alert(1)")).toBe(false);
    expect(isSocialUrl("facebook", "https://user:pw@facebook.com/x")).toBe(false);
    expect(isSocialUrl("facebook", "https://facebook.com:8443/x")).toBe(false);
    expect(isSocialUrl("facebook", "https://notfacebook.com/x")).toBe(false);
  });
});
