import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ShellContext } from "../../contexts/ShellContext.js";

const signOut = vi.fn(async () => {});
vi.mock("../../contexts/AuthContext.jsx", () => ({ useAuth: () => ({ signOut }) }));
const { default: AppCard } = await import("./AppCard.jsx");

it("opens Customise, and logs out to the login page", async () => {
  const openCustomise = vi.fn();
  render(
    <ShellContext.Provider value={{ openCustomise }}>
      <MemoryRouter initialEntries={["/settings"]}>
        <Routes><Route path="/settings" element={<AppCard />} /><Route path="/login" element={<p>Login page</p>} /></Routes>
      </MemoryRouter>
    </ShellContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Customise" }));
  expect(openCustomise).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Log out" }));
  await waitFor(() => screen.getByText("Login page"));
  expect(signOut).toHaveBeenCalledOnce();
});
