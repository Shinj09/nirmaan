import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// The AI and the database are faked; the names are made up.
const { callAssistant, insert } = vi.hoisted(() => ({ callAssistant: vi.fn(), insert: vi.fn(async (/** @type {any} */ _rows) => ({ error: null })) }));
vi.mock("../../lib/assistantApi.js", () => ({ callAssistant }));
vi.mock("../../lib/supabase.js", () => ({ supabase: { from: () => ({ insert }) } }));
vi.mock("../../utils/imageUpload.js", () => ({ validateImageFile: () => "", prepareImageForAi: async () => ({ mime: "image/webp", data: "x" }) }));
import ListPhoto from "./ListPhoto.jsx";
import { MatchPhotoCheck, PeoplePhotoCheck } from "./PhotoChecks.jsx";

const school = (on) => ({ id: "b1", industry_id: "school", modules: on ? { "school.photos": true } : {} });
const choose = (label) => fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { files: [new File(["x"], "a.webp", { type: "image/webp" })] } });
beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
});

it("sends nothing while the school has not agreed", () => {
  render(<MemoryRouter><ListPhoto business={school(false)} role="staff" list="marks" label="From a photo">{() => null}</ListPhoto></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "From a photo" }));
  expect(screen.getByRole("status").textContent).toContain("The owner can switch it on");
  expect(callAssistant).not.toHaveBeenCalled();
});

it("adds only the ticked students, each as their own person, after the button", async () => {
  const row = (name, roll, unsure = false) => ({ name, roll, class: "5", section: "", guardian: "", phone: "", unsure });
  callAssistant.mockResolvedValue({ data: { page: { isList: true, rows: [row("Test Asha", "1"), row("Test Bina", "2"), row("Test C?", "3", true)] } } });
  const saved = vi.fn();
  render(<MemoryRouter><ListPhoto business={school(true)} role="owner" list="students" label="From a photo">
    {({ page }) => <PeoplePhotoCheck kind="student" page={page} business={school(true)} people={[]} onSaved={saved} />}
  </ListPhoto></MemoryRouter>);
  choose("From a photo");
  const button = await screen.findByRole("button", { name: "Add 2 students" });
  expect(insert).not.toHaveBeenCalled();
  expect(Object.keys(callAssistant.mock.calls[0][0]).sort()).toEqual(["business_id", "list", "mode", "photo", "wanted"]);
  fireEvent.click(button);
  await waitFor(() => expect(saved).toHaveBeenCalledWith("Added 2 students."));
  expect(insert.mock.calls[0][0]).toMatchObject([{ full_name: "Test Asha", class_name: "Grade 5", kind: "student", business_id: "b1" }, { full_name: "Test Bina" }]);
});

it("shows marks that replace others, and stops a mark above the full marks", async () => {
  const use = vi.fn(() => "");
  const students = [{ id: "a", full_name: "Test Asha", roll_no: "1" }, { id: "b", full_name: "Test Bina", roll_no: "2" }, { id: "c", full_name: "Test Chandra", roll_no: "3" }];
  render(<MatchPhotoCheck students={students} full={50} current={{ a: "40" }} onUse={use} verb="Fill in"
    page={{ rows: [{ name: "Test Asha", roll: "1", mark: "45", unsure: false }, { name: "Test Bina", roll: "2", mark: "95", unsure: false }] }} />);
  expect(screen.getByText("Now 40; this replaces it.")).toBeTruthy();
  expect(screen.getByText(/Not found on the photo \(1\): Test Chandra/)).toBeTruthy();
  const button = /** @type {HTMLButtonElement} */ (screen.getByRole("button", { name: "Fill in 2 lines" }));
  expect(button.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Mark for Test Bina"), { target: { value: "35" } });
  fireEvent.click(button);
  await waitFor(() => expect(use).toHaveBeenCalledWith([{ id: "a", value: "45" }, { id: "b", value: "35" }]));
});
