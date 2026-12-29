import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const invoke = vi.fn();
const rpc = vi.fn();
const insert = vi.fn();
vi.mock("../../lib/supabase.js", () => ({
  supabase: {
    functions: { invoke: (...a) => invoke(...a) },
    rpc: (...a) => rpc(...a),
    from: () => ({ insert: (row) => { insert(row); return { select: () => ({ single: async () => ({ data: { id: "b1" }, error: null }) }) }; } }),
  },
}));
const { default: CreateBusiness } = await import("./CreateBusiness.jsx");

const onCreated = vi.fn();
function describeAs(text) {
  render(<MemoryRouter><CreateBusiness userId="u1" onCreated={onCreated} /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText("Business name"), { target: { value: "Sita" } });
  fireEvent.change(screen.getByLabelText("What do you do?"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Suggest my setup" }));
}
const type = () => /** @type {HTMLSelectElement} */ (screen.getByLabelText("Business type")).value;

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  rpc.mockResolvedValue({ error: null });
});

describe("Sign-up", () => {
  it("suggests from the words without asking the AI, and saves nothing before the owner confirms", async () => {
    describeAs("Beauty parlour in Butwal");
    await waitFor(() => expect(type()).toBe("beauty salon"));
    expect(invoke).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("switch", { name: "Online orders" }));
    fireEvent.click(screen.getByRole("button", { name: "Create my workspace" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ business_type: "beauty salon", name: "Sita" }));
    // Only what the owner changed is sent.
    expect(rpc.mock.calls).toEqual([["set_module", { p_business_id: "b1", p_module: "commerce.orders", p_on: false }]]);
  });

  it("asks the AI when the words are unclear, without phone numbers", async () => {
    invoke.mockResolvedValue({ data: { type: "restaurant" }, error: null });
    describeAs("We cook for people, call 9800000000");
    await waitFor(() => expect(type()).toBe("restaurant"));
    expect(invoke).toHaveBeenCalledWith("ask-nirmaan", { body: { suggest: "Sita. We cook for people, call" } });
  });

  it.each([
    ["an error", { data: null, error: new Error("x") }, /could not tell/],
    ["a strange answer", { data: { type: "spaceship" }, error: null }, /could not tell/],
    ["none", { data: { type: "none" }, error: null }, /not made for this kind/],
  ])("lets the owner choose after %s", async (_, answer, text) => {
    invoke.mockResolvedValue(answer);
    describeAs("We help people");
    expect(await screen.findByText(text)).toBeTruthy();
    expect(type()).toBe("");
    expect(/** @type {HTMLButtonElement} */ (screen.getByRole("button", { name: "Create my workspace" })).disabled).toBe(true);
  });

  it("says so when a switch did not work, because the workspace exists by then", async () => {
    rpc.mockResolvedValue({ error: { message: "x" } });
    describeAs("Kirana pasal");
    fireEvent.click(await screen.findByRole("switch", { name: "Online orders" }));
    fireEvent.click(screen.getByRole("button", { name: "Create my workspace" }));
    expect(await screen.findByText(/Online orders could not be switched/)).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
  });
});
