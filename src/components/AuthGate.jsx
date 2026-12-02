import React from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthScreen from "./auth/AuthScreen";
import ResetPassword from "./auth/ResetPassword";
import LandingPage from "../pages/LandingPage";

// Signed out: the landing page at "/", the sign-up screen at /signup, and the sign-in screen
// everywhere else (so a link to a trip asks you to sign in, then opens it). A failed Google
// sign-in comes back to the page it started from with an error, which the sign-in screen shows.
// Signed in at /signin or /signup, the app's catch-all route sends you to the dashboard.
export default function AuthGate({ children }) {
    const { user, ready, needsReset, clearNeedsReset } = useAuth();
    const { pathname, search, hash } = useLocation();

    if (!ready) return null;
    if (needsReset) return <ResetPassword onDone={clearNeedsReset} />;
    if (user) return children;

    const oauthError = /error_description=/.test(search + hash);
    if (pathname === "/" && !oauthError) return <LandingPage />;
    return <AuthScreen initialMode={pathname === "/signup" ? "signup" : "signin"} />;
}
