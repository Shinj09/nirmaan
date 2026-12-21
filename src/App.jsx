import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext.jsx";
import ProtectedRoute from "./components/common/ProtectedRoute.jsx";
import AppShell from "./components/app/AppShell.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Privacy from "./pages/Privacy.jsx";
import PublicSite from "./pages/PublicSite.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Settings from "./pages/Settings.jsx";
import AiBuilder from "./pages/AiBuilder.jsx";
import Editor from "./pages/Editor.jsx";
import Menu from "./pages/Menu.jsx";
import Orders from "./pages/Orders.jsx";
import Enquiries from "./pages/Enquiries.jsx";
import Preview from "./pages/Preview.jsx";
import Share from "./pages/Share.jsx";
import LandingAssistant from "./components/assistant/LandingAssistant.jsx";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<><Home /><LandingAssistant /></>} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/s/:slug" element={<PublicSite />} />

        {/* Everything below needs a login and shares the sidebar layout */}
        <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/enquiries" element={<Enquiries />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/editor" element={<Editor />} />
          <Route path="/ai" element={<AiBuilder />} />
          <Route path="/share" element={<Share />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/preview" element={<Preview />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}