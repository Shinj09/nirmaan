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
    expect(screen.getByText(/schools, colleges, coaching centres and consultancies/i)).toBeInTheDocument();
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

  it("keeps built-but-not-live work in the roadmap, not in the feature lists", () => {
    renderHome();
    const roadmap = document.getElementById("roadmap");
    const features = document.getElementById("features");
    const forYou = document.getElementById("for-you");
    for (const later of ["School fees and receipts", "Online admission forms", "Chats for schools", "Website drafts and history"]) {
      expect(roadmap).toHaveTextContent(later);
    }
    for (const section of [features, forYou]) {
      expect(section.textContent).not.toMatch(/fee bill|receipt|admission form|chat|version history|online payment|eSewa|Khalti/i);
    }
  });

  it("has a skip link to the main content and sets the page title", () => {
    renderHome();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#main");
    expect(document.getElementById("main")?.tagName).toBe("MAIN");
    expect(document.title).toMatch(/businesses and schools in Nepal/);
  });
});
