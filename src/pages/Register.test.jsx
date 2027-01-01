import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ signUp: vi.fn(), signInWithPassword: vi.fn() }));
vi.mock("../contexts/AuthContext.jsx", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../lib/supabase.js", () => ({ supabase: { auth } }));
import Login from "./Login.jsx";
import Register from "./Register.jsx";

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
});
const type = (/** @type {RegExp} */ label, /** @type {string} */ value) => fireEvent.change(screen.getByLabelText(label, { selector: "input" }), { target: { value } });

it("tells a new owner to confirm the email address, not as an error", async () => {
  auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
  render(<MemoryRouter><Register /></MemoryRouter>);
  type(/Full name/, "Asha");
  type(/Email/, "asha@example.com");
  type(/Password/, "long-enough-1");
  fireEvent.submit(/** @type {HTMLFormElement} */ (document.querySelector("form")));
  expect((await screen.findByRole("status")).textContent).toContain("asha@example.com");
  expect(document.querySelector("form")).toBeNull();
});

it("explains an unconfirmed address at log in", async () => {
  auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed", message: "Email not confirmed" } });
  render(<MemoryRouter><Login /></MemoryRouter>);
  type(/Email/, "asha@example.com");
  type(/Password/, "long-enough-1");
  fireEvent.submit(/** @type {HTMLFormElement} */ (document.querySelector("form")));
  expect(await screen.findByText(/Please confirm your email address first/)).toBeTruthy();
});

it.each([
  ["a wrong password", { code: "invalid_credentials", status: 400, message: "Invalid login credentials" }, "Wrong email or password."],
  ["a lost connection", { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" }, "Could not reach NIRMAAN"],
])("names %s in plain words", async (_, error, words) => {
  auth.signInWithPassword.mockResolvedValue({ error });
  render(<MemoryRouter><Login /></MemoryRouter>);
  type(/Email/, "asha@example.com");
  type(/Password/, "long-enough-1");
  fireEvent.submit(/** @type {HTMLFormElement} */ (document.querySelector("form")));
  expect((await screen.findByRole("alert")).textContent).toContain(words);
});
