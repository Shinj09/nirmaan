import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// The AI and photo processing are faked: these tests never contact Google or Supabase.
vi.mock("../../lib/aiBuilderApi.js", () => ({ callBuilder: vi.fn() }));
vi.mock("../../utils/imageUpload.js", () => ({
  prepareImageForAi: vi.fn(async () => ({ mime: "image/webp", data: "UklGRaaaa" })),
  validateImageFile: vi.fn(() => ""),
}));

import { callBuilder } from "../../lib/aiBuilderApi.js";
import InspirationPanel from "./InspirationPanel.jsx";
import DesignChecks from "./DesignChecks.jsx";
import { validateSite } from "../../templates/schema.js";
import { sampleRestaurant } from "../../templates/sampleRestaurant.js";

const fakeBuilder = vi.mocked(callBuilder);
const business = { id: "test-business" };
const brief = {
  source: "example.com",
  palette: { primary: "#7a1f3d", accent: "#f4b6c2" },
  fontStyle: "classic",
  mood: ["elegant"],
  sectionOrder: ["hero", "itemList", "contact"],
  layoutNotes: ["big banner"],
  features: ["promo strip"],
};

beforeEach(() => vi.clearAllMocks());

describe("InspirationPanel", () => {
  it("cannot study anything until an address or screenshot is given", () => {
    render(<InspirationPanel business={business} brief={null} setBrief={vi.fn()} />);
    expect(screen.getByRole("button", { name: /study this style/i })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/website address/i), { target: { value: "example.com" } });
    expect(screen.getByRole("button", { name: /study this style/i })).toBeEnabled();
  });

  it("sends the address to the builder and hands back the brief", async () => {
    fakeBuilder.mockResolvedValue({ data: { brief } });
    const setBrief = vi.fn();
    render(<InspirationPanel business={business} brief={null} setBrief={setBrief} />);
    fireEvent.change(screen.getByLabelText(/website address/i), { target: { value: " example.com " } });
    fireEvent.click(screen.getByRole("button", { name: /study this style/i }));
    await waitFor(() => expect(setBrief).toHaveBeenCalledWith(brief));
    expect(callBuilder).toHaveBeenCalledWith({ business_id: "test-business", mode: "inspire", url: "example.com", images: undefined });
  });

  it("shows the problem in plain words when the website cannot be read", async () => {
    fakeBuilder.mockResolvedValue({ error: "I could not read that website. Please upload a screenshot of it instead." });
    render(<InspirationPanel business={business} brief={null} setBrief={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/website address/i), { target: { value: "example.com" } });
    fireEvent.click(screen.getByRole("button", { name: /study this style/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/upload a screenshot/i);
  });

  it("shows the style it took and lets the owner remove it", () => {
    const setBrief = vi.fn();
    render(<InspirationPanel business={business} brief={brief} setBrief={setBrief} />);
    expect(screen.getByText(/Style taken from example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Not all of these can be built yet/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /remove/i }));
    expect(setBrief).toHaveBeenCalledWith(null);
  });
});

describe("DesignChecks", () => {
  const site = () => validateSite(structuredClone(sampleRestaurant)).data;

  it("lists what was fixed automatically", () => {
    render(<DesignChecks site={site()} notes={["Darkened the main colour a little."]} />);
    expect(screen.getByText(/Darkened the main colour/)).toBeInTheDocument();
  });

  it("shows a must-fix when the business cannot be contacted", () => {
    const s = site();
    s.contact = { ...s.contact, phone: "", whatsapp: "", email: "", address: "x" };
    render(<DesignChecks site={s} />);
    expect(screen.getByText(/Add a phone number or WhatsApp/)).toBeInTheDocument();
    expect(screen.queryByText(/Everything we check looks good/)).toBeNull();
  });
});
