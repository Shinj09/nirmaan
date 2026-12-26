import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext.jsx";
import Home from "./Home.jsx";

vi.mock("../contexts/AuthContext.jsx", () => ({ useAuth: vi.fn() }));

beforeAll(() => {
  // jsdom has no IntersectionObserver; the page's fade-in effects need one to exist.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
  );
});

beforeEach(() => vi.mocked(useAuth).mockReturnValue({ user: null }));

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>
  );
}

describe("Homepage", () => {
  it("sends visitors to sign up, and signed-in owners to their dashboard", () => {
    const { unmount } = renderHome();
    const starts = screen.getAllByRole("link", { name: "Get started" });
    expect(starts.length).toBeGreaterThanOrEqual(2);
    for (const link of starts) expect(link).toHaveAttribute("href", "/register");
    for (const link of screen.getAllByRole("link", { name: "Log in" })) expect(link).toHaveAttribute("href", "/login");
    unmount();

    vi.mocked(useAuth).mockReturnValue({ user: { id: "test-user" } });
    renderHome();
    expect(screen.queryByRole("link", { name: "Get started" })).toBeNull();
    for (const link of screen.getAllByRole("link", { name: "Open my dashboard" })) expect(link).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("href", "/dashboard");
  });

  it("no longer says that only cafes and restaurants are supported", () => {
    renderHome();
    expect(screen.queryByText(/cafes and restaurants first/i)).toBeNull();
    expect(screen.getByText(/schools, colleges, restaurants, hotels, shops, clothing stores, boutiques and beauty salons/i)).toBeInTheDocument();
  });

  it("shows school features in the Schools tab", () => {
    renderHome();
    fireEvent.click(screen.getByRole("tab", { name: "Schools and colleges" }));
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("Subjects, marks and printable report cards");
    expect(panel).toHaveTextContent(/parent portal/i);
  });

  it("labels every product picture as a sample", () => {
    renderHome();
    expect(screen.getAllByText("Sample data shown.")).toHaveLength(3);
    expect(screen.getByText("Sample site layout")).toBeInTheDocument();
    expect(screen.getByText(/It is not a\s+live chat yet/)).toBeInTheDocument();
  });

  it("lists fees, admissions, chats and website history as available, and keeps unbuilt work out of the feature lists", () => {
    renderHome();
    fireEvent.click(screen.getByRole("tab", { name: "Schools and colleges" }));
    const school = screen.getByRole("tabpanel");
    expect(school).toHaveTextContent(/online admission form/i);
    expect(school).toHaveTextContent(/fee bills/i);
    expect(school).toHaveTextContent(/printable receipts/i);
    expect(school).toHaveTextContent(/private chat between each parent and the school/i);

    const features = document.getElementById("features");
    expect(features).toHaveTextContent(/save a draft/i);
    expect(features).toHaveTextContent(/last 30 published versions/i);

    // These went live on 2026-12-22, so the roadmap must no longer call them "coming".
    const roadmap = document.getElementById("roadmap");
    expect(roadmap).not.toHaveTextContent(/coming next|fees|admission|chats for schools|drafts/i);

    // Still not built: online payments must never appear as a feature.
    for (const section of [features, document.getElementById("for-you")]) {
      expect(section.textContent).not.toMatch(/online payment|eSewa|Khalti|Fonepay/i);
    }
  });

  it("has a skip link to the main content and sets the page title", () => {
    renderHome();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
    expect(document.getElementById("main")?.tagName).toBe("MAIN");
    expect(document.title).toMatch(/businesses and schools in Nepal/);
  });
});
