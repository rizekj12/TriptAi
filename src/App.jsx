import React, { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AuthGate from "./components/AuthGate";
import DashboardPage from "./pages/DashboardPage";
import ProfilePage from "./pages/ProfilePage";
import NewTripPage from "./pages/NewTripPage";
import TripPage from "./pages/TripPage";
import CalendarPage from "./pages/CalendarPage";
import AllTripsPage from "./pages/AllTripsPage";
import JoinPage from "./pages/JoinPage";
import GuestTripPage from "./pages/GuestTripPage";
import NotificationsPage from "./pages/NotificationsPage";
import GeneratingScreen from "./components/GeneratingScreen";
import PrivacyPage from "./pages/PrivacyPage";

// Development only; Vite drops this import from the live build
const TripPreviewPage = import.meta.env.DEV ? lazy(() => import("./pages/TripPreviewPage")) : null;

export default function App() {
  return (
    <Routes>
      {/* Open without signing in: invite links, a guest's view-only trip, the privacy page */}
      <Route path="/join/:token" element={<JoinPage />} />
      <Route path="/guest/:token" element={<GuestTripPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />

      {/* Local development only (npm run dev): preview the "making your plan" screen without
          generating a trip. Not included in the live site. */}
      {import.meta.env.DEV && <Route path="/preview/generating" element={<GeneratingScreen />} />}
      {import.meta.env.DEV && (
        <Route path="/preview/trip" element={<Suspense fallback={null}><TripPreviewPage /></Suspense>} />
      )}

      {/* Everything else needs an account */}
      <Route
        path="*"
        element={
          <AuthGate>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/new" element={<NewTripPage />} />
              <Route path="/drafts/:draftId" element={<NewTripPage />} />
              <Route path="/trip/:tripId" element={<TripPage />} />
              <Route path="/trips" element={<AllTripsPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AuthGate>
        }
      />
    </Routes>
  );
}
