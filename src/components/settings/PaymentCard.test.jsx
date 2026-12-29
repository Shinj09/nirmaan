import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PaymentCard from "./PaymentCard.jsx";

const db = vi.hoisted(() => ({ settings: /** @type {any} */ (null), methods: /** @type {any[]} */ ([]), writes: /** @type {any[]} */ ([]) }));
vi.mock("../../lib/supabase.js", () => ({
  supabase: {
    from(/** @type {string} */ table) {
      const q = /** @type {any} */ ({});
      let answer = () => ({ data: table === "payment_methods" ? db.methods : db.settings, error: null });
      for (const f of ["select", "eq", "order", "maybeSingle"]) q[f] = () => q;
      for (const f of ["insert", "update"]) q[f] = (/** @type {any} */ row) => { db.writes.push([f, row]); answer = () => ({ data: /** @type {any} */ ([{ business_id: "b1" }]), error: null }); return q; };
      q.then = (/** @type {any} */ ok, /** @type {any} */ bad) => Promise.resolve(answer()).then(ok, bad);
      return q;
    },
    rpc: async (/** @type {string} */ name, /** @type {any} */ args) => { db.methods = [...db.methods, { id: "m" + db.methods.length, ...args.p_data }]; return { data: "m1", error: null }; },
  },
}));
const method = { id: "m0", kind: "esewa", name: "eSewa", payee_name: "Shop", account_no: "9800000001", bank_name: "", bank_branch: "", qr_text: "", instructions: "", is_on: true, is_default: true };
const show = () => render(<MemoryRouter><PaymentCard business={{ id: "b1" }} role="owner" /></MemoryRouter>);

async function add() {
  fireEvent.click(await screen.findByRole("button", { name: "Add a way to pay" }));
  fireEvent.change(screen.getByLabelText(/Account name/), { target: { value: "My Shop" } });
  fireEvent.change(screen.getByLabelText(/eSewa ID/), { target: { value: "9800000001" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
}
beforeEach(() => { db.settings = null; db.methods = []; db.writes = []; });

it("shows the first way to pay at checkout at once", async () => {
  show();
  await add();
  expect(await screen.findByText("Customers can now choose eSewa at checkout.")).toBeInTheDocument();
  expect(db.writes).toEqual([["insert", { qr_on: true, business_id: "b1" }]]);
  expect(screen.getByRole("switch", { name: "Pay first" })).toHaveAttribute("aria-checked", "true");
});

it("does not switch it on again for a second one, but says that customers do not see them", async () => {
  db.settings = { cod_on: true, qr_on: false, whatsapp: "", staff_confirm: true };
  db.methods = [method];
  show();
  await add();
  await waitFor(() => expect(db.methods).toHaveLength(2));
  expect(screen.getByText(/Customers do not see these ways to pay yet/)).toBeInTheDocument();
  expect(db.writes).toEqual([]);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Show them at checkout" }));
  await waitFor(() => expect(screen.queryByText(/Customers do not see these/)).toBeNull());
  expect(db.writes[0][0]).toBe("update");
  expect(db.writes[0][1]).toMatchObject({ qr_on: true });
});
