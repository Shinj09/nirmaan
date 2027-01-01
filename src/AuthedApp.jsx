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

import AppPrompts from "./components/app/AppPrompts.jsx";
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

// The pages with the sidebar. AppShell keeps those of the bottom tabs alive, so it gets the same list.
const pages = {
  "/dashboard": <Dashboard />,
  "/orders": <Orders />,
  "/payments": <Payments />,
  "/bookings": <Bookings />,
  "/customers": <Customers />,
  "/enquiries": <Enquiries />,
  "/menu": <Menu />,
  "/people": <People />,
  "/attendance": <Attendance />,
  "/classes": <Classes />,
  "/marks": <Marks />,
  "/notices": <Notices />,
  "/calendar": <SchoolCalendar />,
  "/messages": <Messages />,
  "/sales": <Sales />,
  "/analytics": <Analytics />,
  "/fees": <Fees />,
  "/admissions": <Admissions />,
  "/editor": <Editor />,
  "/ai": <AiBuilder />,
  "/share": <Share />,
  "/settings": <Settings />,
  "/preview": <Preview />,
};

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
        <Route element={<ProtectedRoute><AppShell pages={pages} /></ProtectedRoute>}>
          {Object.entries(pages).map(([path, element]) => <Route key={path} path={path} element={element} />)}
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
      <AppPrompts />
    </AuthProvider>
  );
}