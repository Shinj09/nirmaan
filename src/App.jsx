import { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import PageGuard from "./components/common/PageGuard.jsx";
import PageLoading from "./components/common/PageLoading.jsx";

// Each part is its own download. A visitor opening a business website (/s/...)
// gets only the website code: no login library, dashboard, editor or AI builder.
const PublicSite = lazy(() => import("./pages/PublicSite.jsx"));
const PreviewSite = lazy(() => import("./pages/PreviewSite.jsx"));
const PublicApply = lazy(() => import("./pages/PublicApply.jsx"));
const PublicBook = lazy(() => import("./pages/PublicBook.jsx"));
const PublicOrder = lazy(() => import("./pages/PublicOrder.jsx"));
const Install = lazy(() => import("./pages/Install.jsx"));
const AuthedApp = lazy(() => import("./AuthedApp.jsx"));

export default function App() {
  return (
    <PageGuard>
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/s/:slug/:page?" element={<PublicSite />} />
        <Route path="/s/:slug/apply" element={<PublicApply />} />
        <Route path="/s/:slug/book" element={<PublicBook />} />
        <Route path="/s/:slug/order/:token" element={<PublicOrder />} />
        <Route path="/preview/:token" element={<PreviewSite />} />
        <Route path="/install" element={<Install />} />
        <Route path="*" element={<AuthedApp />} />
      </Routes>
    </Suspense>
    </PageGuard>
  );
}
