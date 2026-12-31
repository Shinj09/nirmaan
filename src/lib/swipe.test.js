import { afterEach, describe, expect, it } from "vitest";
import { goesOn, hasOpenWork, mayStart, pageShift, swipeKind } from "./swipe.js";

function area(/** @type {string} */ html) {
  document.body.innerHTML = `<div id="area">${html}</div>`;
  return /** @type {HTMLElement} */ (document.getElementById("area"));
}
const $ = (/** @type {string} */ s) => /** @type {any} */ (document.querySelector(s));
afterEach(() => { document.body.innerHTML = ""; });

describe("swiping between tabs", () => {
  it("tells a swipe from scrolling", () => {
    expect(swipeKind(5, 5)).toBe("unclear");
    expect(swipeKind(40, 10)).toBe("swipe");
    expect(swipeKind(20, 60)).toBe("scroll");
    expect(swipeKind(30, 25)).toBe("scroll");
  });
  it("opens the next tab when far enough or flicked, not when the finger turns back", () => {
    expect(goesOn(-200, 0, 400)).toBe(true);
    expect(goesOn(-60, 0, 400)).toBe(false);
    expect(goesOn(-60, -0.8, 400)).toBe(true);
    expect(goesOn(-200, 0.6, 400)).toBe(false);
  });
  it("follows the finger, and resists at the end", () => {
    expect(pageShift(-120, 400, true)).toBe(-120);
    expect(pageShift(-900, 400, true)).toBe(-400);
    expect(pageShift(-120, 400, false)).toBe(-30);
  });
  it("leaves the screen's edges, fields and sideways lists alone", () => {
    const a = area('<p>x</p><input><div id="wide" style="overflow-x:auto"><b>y</b></div>');
    expect(mayStart($("p"), 200, 400, a)).toBe(true);
    expect(mayStart($("p"), 10, 400, a)).toBe(false);
    expect(mayStart($("p"), 395, 400, a)).toBe(false);
    expect(mayStart($("input"), 200, 400, a)).toBe(false);
    expect(mayStart($("b"), 200, 400, a)).toBe(true);
    Object.defineProperty($("#wide"), "scrollWidth", { value: 900 });
    expect(mayStart($("b"), 200, 400, a)).toBe(false);
  });
  it("never leaves typed text, an open dialog or an unsaved sale behind", () => {
    const a = area('<textarea></textarea><input type="search"><form data-unsaved="false"></form>');
    const [text, search] = [$("textarea"), $("input")];
    expect(hasOpenWork(a, [text, search])).toBe(false);
    search.value = "bag";
    expect(hasOpenWork(a, [text, search])).toBe(false);
    text.value = "Dear parents";
    expect(hasOpenWork(a, [text])).toBe(true);
    text.value = "";
    text.focus();
    expect(hasOpenWork(a, [])).toBe(true);
    text.blur();
    $("form").dataset.unsaved = "true";
    expect(hasOpenWork(a, [])).toBe(true);
    expect(hasOpenWork(area('<div role="dialog"></div>'), [])).toBe(true);
  });
});
