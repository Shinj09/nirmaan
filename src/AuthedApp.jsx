import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext.jsx";
import ProtectedRoute from "./components/common/ProtectedRoute.jsx";
const AppShell = lazy(() => import("./components/app/AppShell.jsx"));
const Home = lazy(() => import("./pages/Home.jsx"));
const Login = lazy(() => import("./pages/Login.jsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.jsx"));
const Register = lazy(() => import("./pages/Register.jsx"));
const DeleteAccount = lazy(() => import("./pages/DeleteAccount.jsx"));
const Privacy = lazy(() => import("./pages/Privacy.jsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));
const AiBuilder = lazy(() => import("./pages/AiBuilder.jsx"));
const Editor = lazy(() => import("./pages/Editor.jsx"));
const Menu = lazy(() => import("./pages/Menu.jsx"));
const People = lazy(() => import("./pages/People.jsx"));
const Attendance = lazy(() => import("./pages/Attendance.jsx"));
const Classes = lazy(() => import("./pages/Classes.jsx"));
const Marks = lazy(() => import("./pages/Marks.jsx"));
const Notices = lazy(() => import("./pages/Notices.jsx"));
const SchoolCalendar = lazy(() => import("./pages/SchoolCalendar.jsx"));
const Orders = lazy(() => import("./pages/Orders.jsx"));
const Bookings = lazy(() => import("./pages/Bookings.jsx"));
const Customers = lazy(() => import("./pages/Customers.jsx"));
const Enquiries = lazy(() => import("./pages/Enquiries.jsx"));
const Preview = lazy(() => import("./pages/Preview.jsx"));
const Share = lazy(() => import("./pages/Share.jsx"));
const Join = lazy(() => import("./pages/Join.jsx"));
const Family = lazy(() => import("./pages/Family.jsx"));
const Messages = lazy(() => import("./pages/Messages.jsx"));
const Fees = lazy(() => import("./pages/Fees.jsx"));
const Admissions = lazy(() => import("./pages/Admissions.jsx"));
const LandingAssistant = lazy(() => import("./components/assistant/LandingAssistant.jsx"));

import PageLoading from "./components/common/PageLoading.jsx";

// Everything except the public business websites. It is loaded only when needed,
// so website visitors never download login, dashboard, editor or AI builder code.
export default function AuthedApp() {
  return (
    <AuthProvider>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<><Home /><LandingAssistant /></>} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/register" element={<Register />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/join/:code" element={<Join />} />

        {/* Parents and guardians: their own simple layout, no business sidebar */}
        <Route path="/family" element={<ProtectedRoute><Family /></ProtectedRoute>} />

        <Route path="/delete-account" element={<ProtectedRoute><DeleteAccount /></ProtectedRoute>} />

        {/* Everything below needs a login and shares the sidebar layout */}
        <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/bookings" element={<Bookings />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/enquiries" element={<Enquiries />} />
          <Route path="/menu" element={<Menu />} />
          <Route path="/people" element={<People />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/classes" element={<Classes />} />
          <Route path="/marks" element={<Marks />} />
          <Route path="/notices" element={<Notices />} />
          <Route path="/calendar" element={<SchoolCalendar />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/fees" element={<Fees />} />
          <Route path="/admissions" element={<Admissions />} />
          <Route path="/editor" element={<Editor />} />
          <Route path="/ai" element={<AiBuilder />} />
          <Route path="/share" element={<Share />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/preview" element={<Preview />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </AuthProvider>
  );
}