import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ResetPassword from "./ResetPassword.jsx";
import ForgotPassword from "./ForgotPassword.jsx";
import { useAuth } from "../contexts/AuthContext.jsx";
import { supabase } from "../lib/supabase.js";
import { FOCUS_TYPES, typeChoices } from "../templates/industries.js";

vi.mock("../contexts/AuthContext.jsx", () => ({ useAuth: vi.fn() }));
vi.mock("../lib/supabase.js", () => ({
  supabase: { auth: { updateUser: vi.fn(), signOut: vi.fn(), resetPasswordForEmail: vi.fn() } },
}));

const user = { id: "u1", email: "owner@example.com" };
const show = (page) => render(<MemoryRouter>{page}</MemoryRouter>);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function fill(next, again) {
  fireEvent.change(screen.getByLabelText(/^New password \(/), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("New password again"), { target: { value: again } });
  fireEvent.click(screen.getByRole("button", { name: "Save new password" }));
}

describe("Set a new password", () => {
  it("refuses someone who is only logged in, without a link from the email", () => {
    vi.mocked(useAuth).mockReturnValue({ user, loading: false, recovering: false });
    show(<ResetPassword />);
    expect(screen.queryByRole("button", { name: "Save new password" })).toBeNull();
    expect(screen.getByRole("link", { name: "Send me a new link" })).toHaveAttribute("href", "/forgot-password");
  });

  it("checks the password, saves it and logs out other devices", async () => {
    const endRecovery = vi.fn();
    vi.mocked(useAuth).mockReturnValue({ user, loading: false, recovering: true, endRecovery });
    vi.mocked(supabase.auth.updateUser).mockResolvedValue(/** @type {any} */ ({ error: null }));
    show(<ResetPassword />);
    fill("goodpass1", "goodpass2");
    expect(screen.getByRole("alert")).toHaveTextContent(/not the same/);
    expect(supabase.auth.updateUser).not.toHaveBeenCalled();
    fill("goodpass1", "goodpass1");
    await waitFor(() => expect(endRecovery).toHaveBeenCalled());
    expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: "goodpass1" });
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: "others" });
  });
});

describe("Forgot password", () => {
  it("does not reveal whether the account exists", async () => {
    vi.mocked(supabase.auth.resetPasswordForEmail).mockResolvedValue(/** @type {any} */ ({ error: null }));
    show(<ForgotPassword />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "who@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send the link" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/If an account uses/);
  });
});

describe("Business types for new sign-ups", () => {
  it("offers the focus types, and keeps an older business's own type", () => {
    expect(FOCUS_TYPES).toHaveLength(8);
    expect(typeChoices("hotel")).toHaveLength(8);
    expect(typeChoices("consultancy").at(-1)).toEqual({ value: "consultancy", label: "Consultancy" });
  });
});
