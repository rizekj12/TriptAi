// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import AllTripsPage from "../AllTripsPage";

const deleteTrip = vi.fn();
const downloadPdf = vi.fn();
vi.mock("../../hooks/useTrips", () => ({
  useTrips: vi.fn(),
  useDeleteTrip: () => ({ mutate: deleteTrip, isPending: false }),
  useStartGeneration: () => ({ mutate: vi.fn() }),
  useDownloadPdf: () => ({ mutate: downloadPdf, isPending: false, isError: false }),
}));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => ({ user: { id: "me", user_metadata: {} } }) }));
vi.mock("../../components/AppHeader", () => ({ default: () => null }));
vi.mock("../../components/BottomTabBar", () => ({ default: () => null }));
vi.mock("../../components/dashboard/TripThumb", () => ({ default: () => <div /> }));

import { useTrips } from "../../hooks/useTrips";

const trip = (id, destination, start, end, extra = {}) => ({
  id,
  user_id: "me",
  destination,
  cities: ["City"],
  status: "ready",
  created_at: "2026-01-01T00:00:00Z",
  itinerary_data: { _form_data: { cities: start ? [{ name: "City", checkIn: start, checkOut: end }] : [] } },
  ...extra,
});

function Where() {
  const location = useLocation();
  return <p data-testid="where">{location.pathname + location.search}</p>;
}

const renderAt = (url = "/trips") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/trips" element={<AllTripsPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>
  );

const tab = (name) => within(screen.getByRole("group", { name: "Show" })).getByRole("button", { name });

const cardNames = () => screen.queryAllByRole("button", { name: /Trip options/ }).map((b) => b.closest("li").querySelector("p").textContent);

describe("AllTripsPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-13T12:00:00"));
    deleteTrip.mockReset();
    useTrips.mockReturnValue({
      isLoading: false,
      data: [
        trip("japan", "Japan", "2026-11-01", "2026-11-08", { cities: ["Tokyo"] }),
        trip("peru", "Peru", "2025-04-01", "2025-04-10"),
        trip("chile", "Chile", "2026-12-01", "2026-12-05", { user_id: "friend" }),
        trip("draft", "Brazil", null, null, { status: "draft" }),
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  test("lists every trip with counts on each tab", () => {
    renderAt();
    expect(screen.getByRole("heading", { name: "All trips" })).toBeInTheDocument();
    expect(cardNames()).toEqual(["Japan", "ChileShared", "Brazil", "Peru"]);
    expect(tab(/Upcoming/).textContent).toBe("Upcoming2");
    expect(tab(/Shared with me/).textContent).toBe("Shared with me1");
  });

  test("tabs filter the list and are kept in the URL", () => {
    renderAt();
    fireEvent.click(tab(/Past/));
    expect(cardNames()).toEqual(["Peru"]);
    expect(screen.getByTestId("where").textContent).toBe("/trips?filter=past");
    expect(screen.getAllByText("Past").length).toBeGreaterThan(1); // tab + badge
    fireEvent.click(tab(/Drafts/));
    expect(cardNames()).toEqual(["Brazil"]);
  });

  test("opens on the tab in ?filter=", () => {
    renderAt("/trips?filter=shared");
    expect(tab(/Shared with me/)).toHaveAttribute("aria-pressed", "true");
    expect(cardNames()).toEqual(["ChileShared"]);
  });

  test("sorting by most recent puts the latest trip dates first", () => {
    renderAt();
    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "latest" } });
    expect(cardNames()).toEqual(["ChileShared", "Japan", "Peru", "Brazil"]);
    expect(screen.getByTestId("where").textContent).toBe("/trips?sort=latest");
  });

  test("search narrows the list, with a way back when nothing matches", () => {
    renderAt();
    fireEvent.change(screen.getByLabelText("Search trips"), { target: { value: "tokyo" } });
    expect(cardNames()).toEqual(["Japan"]);
    fireEvent.change(screen.getByLabelText("Search trips"), { target: { value: "atlantis" } });
    expect(screen.getByText("No trips match “atlantis”")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Clear search/ }));
    expect(cardNames()).toHaveLength(4);
  });

  test("an empty tab says so and offers a new itinerary", () => {
    useTrips.mockReturnValue({ isLoading: false, data: [trip("japan", "Japan", "2026-11-01", "2026-11-08")] });
    renderAt("/trips?filter=drafts");
    expect(screen.getByText("No drafts")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /New itinerary/ }).map((a) => a.getAttribute("href"))).toContain("/new");
  });

  test("cards open the trip", () => {
    renderAt();
    fireEvent.click(screen.getByText("Japan"));
    expect(screen.getByTestId("where").textContent).toBe("/trip/japan");
  });

  test("drafts open the questionnaire", () => {
    renderAt("/trips?filter=drafts");
    fireEvent.click(screen.getByText("Brazil"));
    expect(screen.getByTestId("where").textContent).toBe("/drafts/draft");
  });

  test("the card menu works like the dashboard's", () => {
    renderAt();
    const japan = screen.getByText("Japan").closest("li");
    fireEvent.click(within(japan).getByRole("button", { name: "Trip options" }));
    fireEvent.click(within(japan).getByRole("button", { name: /Delete/ }));
    expect(deleteTrip).toHaveBeenCalledWith("japan");

    // A shared trip can be left, not deleted
    const chile = screen.getByText("Chile").closest("li");
    fireEvent.click(within(chile).getByRole("button", { name: "Trip options" }));
    expect(within(chile).queryByRole("button", { name: /Delete/ })).toBeNull();
    fireEvent.click(within(chile).getByRole("button", { name: /Leave trip/ }));
    expect(screen.getByTestId("where").textContent).toBe("/trip/chile?section=crew");
  });
});
