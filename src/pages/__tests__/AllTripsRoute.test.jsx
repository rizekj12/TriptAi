// @vitest-environment jsdom
import { describe, test, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../../App";

// Only the routing is under test: sign-in passes straight through and each page is a stub
vi.mock("../../components/AuthGate", () => ({ default: ({ children }) => children }));
const { stub } = vi.hoisted(() => ({ stub: (name) => ({ default: () => name }) }));
vi.mock("../AllTripsPage", () => stub("All trips page"));
vi.mock("../DashboardPage", () => stub("Dashboard page"));
vi.mock("../ProfilePage", () => stub("Profile page"));
vi.mock("../NewTripPage", () => stub("New trip page"));
vi.mock("../TripPage", () => stub("Trip page"));
vi.mock("../CalendarPage", () => stub("Calendar page"));
vi.mock("../JoinPage", () => stub("Join page"));
vi.mock("../GuestTripPage", () => stub("Guest page"));
vi.mock("../NotificationsPage", () => stub("Notifications page"));
vi.mock("../PrivacyPage", () => stub("Privacy page"));
vi.mock("../TripPreviewPage", () => stub("Preview page"));
vi.mock("../../components/GeneratingScreen", () => stub("Generating"));

describe("/trips route", () => {
  test("shows the All Trips page", () => {
    render(
      <MemoryRouter initialEntries={["/trips?filter=past"]}>
        <App />
      </MemoryRouter>
    );
    expect(screen.getByText("All trips page")).toBeInTheDocument();
  });
});
