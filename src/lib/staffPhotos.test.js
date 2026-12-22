import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

// Supabase is faked: these tests never contact a server.
const { createSignedUrls, from } = vi.hoisted(() => {
  const createSignedUrls = vi.fn();
  return { createSignedUrls, from: vi.fn(() => ({ createSignedUrls })) };
});
vi.mock("./supabase.js", () => ({ supabase: { storage: { from } } }));

import { PHOTO_LINK_SECONDS, photoSource, useStaffPhotoLinks } from "./staffPhotos.js";

const OLD_LINK = "https://demo.supabase.co/storage/v1/object/public/business-media/b1/old.webp";
const staff = (photo_path, photo_url = null) => ({ kind: "staff", full_name: "Test Staff", photo_path, photo_url });

beforeEach(() => vi.clearAllMocks());

describe("photoSource", () => {
  it("uses the private file when there is one", () => {
    expect(photoSource(staff("b1/a.webp", OLD_LINK))).toEqual({ path: "b1/a.webp" });
  });
  it("still shows a photo saved before the move, by its old link", () => {
    expect(photoSource(staff(null, OLD_LINK))).toEqual({ url: OLD_LINK });
    expect(photoSource(staff(undefined, "javascript:alert(1)"))).toBeNull();
  });
  it("gives nothing for students or people without a photo", () => {
    expect(photoSource({ kind: "student", photo_path: "b1/a.webp" })).toBeNull();
    expect(photoSource(staff(null))).toBeNull();
    expect(photoSource(null)).toBeNull();
  });
});

describe("useStaffPhotoLinks", () => {
  it("asks for every private photo link in one request", async () => {
    createSignedUrls.mockResolvedValue({
      data: [
        { path: "b1/a.webp", signedUrl: "https://demo.test/sign/a", error: null },
        { path: "b1/b.jpg", signedUrl: null, error: "Either the object does not exist or you do not have access to it" },
      ],
      error: null,
    });
    const people = [staff("b1/a.webp"), staff("b1/a.webp"), staff("b1/b.jpg"), staff(null, OLD_LINK), { kind: "student" }];
    const { result } = renderHook(() => useStaffPhotoLinks(people));

    expect(result.current.photoFor(people[0])).toBe(""); // still loading: the letters show
    expect(result.current.photoFor(people[3])).toBe(OLD_LINK); // an old link needs no request
    await waitFor(() => expect(result.current.photoFor(people[0])).toBe("https://demo.test/sign/a"));
    expect(from).toHaveBeenCalledWith("staff-photos");
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
    expect(createSignedUrls).toHaveBeenCalledWith(["b1/a.webp", "b1/b.jpg"], PHOTO_LINK_SECONDS);
    expect(result.current.photoFor(people[2])).toBe(""); // a photo it may not open shows the letters
  });

  it("asks for a new link once when a photo fails to load", async () => {
    createSignedUrls
      .mockResolvedValueOnce({ data: [{ path: "b1/a.webp", signedUrl: "https://demo.test/sign/1" }], error: null })
      .mockResolvedValueOnce({ data: [{ path: "b1/a.webp", signedUrl: "https://demo.test/sign/2" }], error: null });
    const people = [staff("b1/a.webp")];
    const { result } = renderHook(() => useStaffPhotoLinks(people));
    await waitFor(() => expect(result.current.photoFor(people[0])).toBe("https://demo.test/sign/1"));

    act(() => result.current.retry(people[0]));
    await waitFor(() => expect(result.current.photoFor(people[0])).toBe("https://demo.test/sign/2"));
    act(() => result.current.retry(people[0]));
    expect(createSignedUrls).toHaveBeenCalledTimes(2);
  });

  it("shows the letters, without asking again, when the request fails", async () => {
    createSignedUrls.mockRejectedValue(new Error("offline"));
    const { result, rerender } = renderHook(({ list }) => useStaffPhotoLinks(list), { initialProps: { list: [staff("b1/a.webp")] } });
    await act(async () => {}); // the failed request finishes
    // The list is loaded again (a new array with the same person): the failed photo is not asked for again.
    rerender({ list: [staff("b1/a.webp")] });
    await act(async () => {});
    expect(result.current.photoFor(staff("b1/a.webp"))).toBe("");
    expect(createSignedUrls).toHaveBeenCalledTimes(1);
  });
});
