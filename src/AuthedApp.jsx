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
const Join = lazy(() => import("./pages/Join.jsx"));
const Family = lazy(() => import("./pages/Family.jsx"));
const LandingAssistant = lazy(() => import("./components/assistant/LandingAssistant.jsx"));

import PageLoading from "./components/common/PageLoading.jsx";
import { pageCode } from "./pageCode.js";

const Dashboard = lazy(pageCode["/dashboard"]);
const Settings = lazy(pageCode["/settings"]);
const AiBuilder = lazy(pageCode["/ai"]);
const Editor = lazy(pageCode["/editor"]);
const Menu = lazy(pageCode["/menu"]);
const People = lazy(pageCode["/people"]);
const Attendance = lazy(pageCode["/attendance"]);
const Classes = lazy(pageCode["/classes"]);
const Marks = lazy(pageCode["/marks"]);
const Notices = lazy(pageCode["/notices"]);
const SchoolCalendar = lazy(pageCode["/calendar"]);
const Orders = lazy(pageCode["/orders"]);
const Payments = lazy(pageCode["/payments"]);
const Bookings = lazy(pageCode["/bookings"]);
const Customers = lazy(pageCode["/customers"]);
const Enquiries = lazy(pageCode["/enquiries"]);
const Preview = lazy(pageCode["/preview"]);
const Share = lazy(pageCode["/share"]);
const Messages = lazy(pageCode["/messages"]);
const Sales = lazy(pageCode["/sales"]);
const Analytics = lazy(pageCode["/analytics"]);
const Fees = lazy(pageCode["/fees"]);
const Admissions = lazy(pageCode["/admissions"]);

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
          <Route path="/payments" element={<Payments />} />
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
          <Route path="/sales" element={<Sales />} />
          <Route path="/analytics" element={<Analytics />} />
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