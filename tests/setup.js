// Runs before every test file. Adds matchers like expect(el).toBeInTheDocument()
// and removes rendered components after each test so tests cannot affect each other.
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

afterEach(cleanup);
