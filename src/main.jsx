import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AppearanceProvider } from "./contexts/AppearanceContext.jsx";
import { watchForUpdates } from "./lib/freshCode.js";
import "./styles/index.css";

watchForUpdates();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AppearanceProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppearanceProvider>
  </React.StrictMode>
);