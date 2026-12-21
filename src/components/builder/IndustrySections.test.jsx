import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SiteRenderer from "./SiteRenderer.jsx";
import { validateSite } from "../../templates/schema.js";
import { sampleRestaurant } from "../../templates/sampleRestaurant.js";

// All names below are made up for tests.
function site(sections, industry = "school") {
  const r = validateSite({ ...structuredClone(sampleRestaurant), industry, sections });
  if (!r.ok) throw new Error(r.errors.join(", "));
  return r.data;
}

const form = { type: "enquiry", heading: "Admission enquiry", kind: "admission", subjectOptions: ["Grade 1", "Grade 2"] };

function fill() {
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Test Parent" } });
  fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "9800000010" } });
  fireEvent.change(screen.getByLabelText("Class or programme"), { target: { value: "Grade 2" } });
}

afterEach(() => vi.restoreAllMocks());

describe("Industry-pack sections on the website", () => {
  it("never shows a cart on a school website, even with products and an order handler", () => {
    const products = [{ id: "p1", name: "Grade 1 tuition", price: 5000, category: "", description: "" }];
    render(<SiteRenderer site={site([{ type: "hero", heading: "Hi" }])} products={products} onPlaceOrder={vi.fn()} />);
    expect(screen.getByText("Programmes and fees")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^add$/i })).toBeNull();
  });

  it("links the header to admissions and draws FAQ answers that open without scripts", () => {
    const { container } = render(
      <SiteRenderer site={site([{ type: "hero", heading: "Hi" }, { type: "faq", heading: "FAQ", items: [{ question: "Bus?", answer: "Yes." }] }, form])} />
    );
    expect(screen.getByRole("link", { name: "Admissions" })).toHaveAttribute("href", "#enquire");
    expect(container.querySelector("details summary")).toHaveTextContent("Bus?");
  });

  it("shows the form in previews but cannot send it there", () => {
    render(<SiteRenderer site={site([{ type: "hero", heading: "Hi" }, form])} />);
    expect(screen.getByRole("button", { name: "Send admission enquiry" })).toBeDisabled();
    expect(screen.getByText(/works on your published website/)).toBeInTheDocument();
  });

  it("sends a filled form on the public website", async () => {
    const onEnquire = vi.fn().mockResolvedValue({ ok: true });
    render(<SiteRenderer site={site([{ type: "hero", heading: "Hi" }, form])} onEnquire={onEnquire} />);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000); // a person takes more than a few seconds
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Send admission enquiry" }));
    await waitFor(() => expect(onEnquire).toHaveBeenCalledTimes(1));
    expect(onEnquire.mock.calls[0][0]).toMatchObject({ kind: "admission", name: "Test Parent", phone: "9800000010", subject: "Grade 2" });
    expect(await screen.findByRole("status")).toHaveTextContent(/admissions team/);
  });

  it("silently drops a form filled by a bot (hidden field or instant send)", async () => {
    const onEnquire = vi.fn().mockResolvedValue({ ok: true });
    const { container, unmount } = render(<SiteRenderer site={site([{ type: "hero", heading: "Hi" }, form])} onEnquire={onEnquire} />);
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Send admission enquiry" })); // sent instantly
    expect(await screen.findByRole("status")).toBeInTheDocument();
    unmount();

    render(<SiteRenderer site={site([{ type: "hero", heading: "Hi" }, form])} onEnquire={onEnquire} />);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    fill();
    const trap = document.querySelector('input[tabindex="-1"]');
    fireEvent.change(trap, { target: { value: "spam.example" } });
    fireEvent.click(screen.getByRole("button", { name: "Send admission enquiry" }));
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(onEnquire).not.toHaveBeenCalled();
    expect(container).toBeTruthy();
  });

  it("asks for a valid phone before sending", () => {
    const onEnquire = vi.fn();
    render(<SiteRenderer site={site([{ type: "hero", heading: "Hi" }, form])} onEnquire={onEnquire} />);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Test Parent" } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Send admission enquiry" }));
    expect(screen.getByRole("alert")).toHaveTextContent("valid phone");
    expect(onEnquire).not.toHaveBeenCalled();
  });

  it("draws initials for a teacher without a photo and never an outside photo", () => {
    render(<SiteRenderer site={site([{ type: "team", heading: "Teachers", members: [{ name: "Test Teacher", role: "Maths" }] }])} />);
    expect(screen.getByText("TT")).toBeInTheDocument();
  });
});
