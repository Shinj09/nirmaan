import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";

const publicRpc = vi.hoisted(() => vi.fn(() => new Promise(() => {})));
vi.mock("../lib/publicApi.js", () => ({ publicRpc, publicFunction: vi.fn() }));
import PublicSite from "./PublicSite.jsx";

it("asks for everything at once: nothing waits for a slow answer", async () => {
  render(<MemoryRouter initialEntries={["/s/shop"]}><Routes><Route path="/s/:slug" element={<PublicSite />} /></Routes></MemoryRouter>);
  await waitFor(() => expect(publicRpc).toHaveBeenCalledTimes(5));
  const asked = /** @type {any[][]} */ (publicRpc.mock.calls).map((call) => call[0]);
  expect(asked.sort()).toEqual(["booking_page", "get_public_products", "get_public_site", "payment_options", "public_business_details"]);
});
