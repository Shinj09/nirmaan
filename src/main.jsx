import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AppearanceProvider } from "./contexts/AppearanceContext.jsx";
import "./styles/index.css";

// After an update a page that was left open may ask for a file that no longer exists: load the new version, once.
window.addEventListener("vite:preloadError", () => {
  try {
    const last = Number(sessionStorage.getItem("nirmaan.reloaded"));
    if (Date.now() - last < 60000) return;
    sessionStorage.setItem("nirmaan.reloaded", String(Date.now()));
  } catch {
    return;
  }
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppearanceProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppearanceProvider>
  </React.StrictMode>
);