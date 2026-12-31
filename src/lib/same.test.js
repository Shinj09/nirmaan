import { expect, it } from "vitest";
import { unlessSame } from "./same.js";

it("keeps the old list when nothing changed, and takes the new one when something did", () => {
  const old = [{ id: 1, status: "new" }];
  expect(unlessSame([{ id: 1, status: "new" }])(old)).toBe(old);
  const fresh = [{ id: 1, status: "done" }];
  expect(unlessSame(fresh)(old)).toBe(fresh);
  expect(unlessSame(fresh)(null)).toBe(fresh);
  expect(unlessSame([])(old)).toEqual([]);
});
