// @vitest-environment jsdom
// Itinerary page (Design A): every day in a strip, arrows, previous/next, and the URL
import { describe, test, expect, vi, beforeAll, afterAll } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

vi.mock("../../hooks/useTrips", () => ({
  useDownloadPdf: () => ({ mutate: vi.fn(), isPending: false }),
  useTrip: vi.fn(),
  useStartGeneration: vi.fn(),
  useEditItinerary: () => ({ mutate: vi.fn(), isError: false }),
  useRegenerateDay: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useLoadDayFood: () => loadDayFood,
}));
const loadDayFood = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false, isError: false, variables: undefined }));
vi.mock("../../hooks/useCollab", () => ({ useCollab: () => ({ data: undefined }) }));
const auth = vi.hoisted(() => ({ user: { id: "me" } }));
vi.mock("../../context/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../components/DayMap", () => ({ default: ({ items }) => <div data-testid="map">{items.length} pins</div> }));
vi.mock("../../components/crew/CrewBubbles", () => ({ default: () => null }));
vi.mock("../../components/EventsPanel", () => ({ default: () => <div>Events panel</div> }));
vi.mock("../../components/FoodSpotsPanel", () => ({ default: () => <div>Food panel</div> }));
vi.mock("../../components/reservations/ReservationsPanel", () => ({ default: () => <div>Reservations panel</div> }));
vi.mock("../../components/reservations/MyReservationsPanel", () => ({ default: () => <div>My reservations panel</div> }));
vi.mock("../../components/crew/CrewPanel", () => ({ default: () => <div>Crew panel</div> }));
vi.mock("../../components/photos/PhotosPanel", () => ({ default: ({ days }) => <div>Photos panel ({days.length} days)</div> }));

const { TripView } = await import("../TripPage");

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  window.scrollTo = vi.fn();
});

const spot = (title) => ({ title, coords: [35, 139], address: `${title} address`, links: {} });
const itinerary = {
  days: [
    { key: "d1", date: "Day 1 (Tokyo)", title: "Arrival in Asakusa", markers: ["a", "b"], notes: ["Rest up"], hotel: { name: "Hotel Sakura", address: "Ginza", coords: [35, 139] } },
    { key: "d2", date: "Day 2 (Tokyo)", title: "Shibuya and Harajuku", markers: ["c"], notes: [] },
    { key: "d3", date: "Day 3 (Kyoto)", title: "Bullet train to Kyoto", markers: [], notes: [] },
  ],
  spots: { a: spot("Senso-ji"), b: spot("Skytree"), c: spot("Meiji Shrine") },
  events: [],
  // Food near day 1's stops (issue #158)
  nearbyFood: {
    a: { spots: [{ name: "Near Cafe", km: 0.1, coords: [35, 139] }, { name: "Far Soba", km: 1.2, coords: [35, 139] }] },
    b: { spots: [{ name: "Tower Ramen", km: 0.3, coords: [35, 139] }] },
  },
};
const formData = {
  country: "Japan",
  cities: [
    { name: "Tokyo", checkIn: "2030-04-01", checkOut: "2030-04-03" },
    { name: "Kyoto", checkIn: "2030-04-03", checkOut: "2030-04-04" },
  ],
};

let location;
function Where() {
  location = useLocation();
  return null;
}
const renderAt = (path = "/trip/t1", viewer = "owner") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TripView tripId="t1" itinerary={itinerary} formData={formData} foodSpots={{}} homebases={{}} viewer={viewer} />
      <Where />
    </MemoryRouter>
  );

const dayHeading = () => screen.getByRole("heading", { level: 2 });
const days = () => within(screen.getByRole("navigation", { name: "Days" }));

describe("TripView", () => {
  test("shows every day in the strip and opens on day 1", () => {
    renderAt();
    expect(days().getAllByRole("button", { name: /^Day \d/ })).toHaveLength(3);
    expect(dayHeading()).toHaveTextContent("Arrival in Asakusa");
    expect(screen.getByText(/Day 1 of 3 · Mon, Apr 1 · Tokyo/)).toBeInTheDocument();
    expect(screen.getByTestId("map")).toHaveTextContent("3 pins"); // 2 stops + hotel
    expect(screen.getByText("Hotel Sakura")).toBeInTheDocument();
  });

  test("on phones: tabs, then days, then the map, then the day's plan; no bottom day navigation", () => {
    renderAt();
    const itineraryRegion = screen.getByRole("region", { name: "Day itinerary" });
    const mapRegion = screen.getByRole("region", { name: "Day map" });
    const tabs = screen.getByRole("navigation", { name: "Trip sections" });
    expect(within(tabs).getAllByRole("button").map((button) => button.textContent.trim())).toEqual([
      "Itinerary",
      "Local events",
      "Food map",
      "Reservations",
      "Photos",
      "Travel crew",
    ]);
    const dayStrip = screen.getByRole("navigation", { name: "Days" });
    const follows = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(tabs, dayStrip)).toBe(true);
    expect(itineraryRegion.contains(dayStrip)).toBe(true);
    expect(follows(dayStrip, mapRegion)).toBe(true);
    expect(follows(mapRegion, dayHeading())).toBe(true);
    expect(screen.getAllByTestId("map")).toHaveLength(1);
    expect(screen.queryByRole("navigation", { name: "Previous and next day" })).toBeNull();
  });

  test("on wider screens the map sits beside the plan", () => {
    const original = window.matchMedia;
    window.matchMedia = (query) => ({ matches: query === "(min-width: 768px)", addEventListener() {}, removeEventListener() {} });
    try {
      renderAt();
      const itineraryRegion = screen.getByRole("region", { name: "Day itinerary" });
      const mapRegion = screen.getByRole("region", { name: "Day map" });
      expect(itineraryRegion.contains(mapRegion)).toBe(false);
      expect(itineraryRegion.compareDocumentPosition(mapRegion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getAllByTestId("map")).toHaveLength(1);
    } finally {
      window.matchMedia = original;
    }
  });

  test("the arrows move between days and stop at the ends", async () => {
    renderAt();
    expect(days().getByRole("button", { name: "Previous day" })).toBeDisabled();
    fireEvent.click(days().getByRole("button", { name: "Next day" }));
    await waitFor(() => expect(dayHeading()).toHaveTextContent("Shibuya and Harajuku"));
    expect(location.search).toBe("?day=2");
    fireEvent.click(days().getByRole("button", { name: "Next day" }));
    await waitFor(() => expect(dayHeading()).toHaveTextContent("Bullet train to Kyoto"));
    expect(screen.getByText(/Day 3 of 3 · Wed, Apr 3 · Kyoto/)).toBeInTheDocument();
    expect(days().getByRole("button", { name: "Next day" })).toBeDisabled();
  });

  test("tapping a day chip and the top arrows change the day", async () => {
    renderAt();
    fireEvent.click(days().getByRole("button", { name: /Day 3, Wed, Apr 3, Kyoto/ }));
    await waitFor(() => expect(dayHeading()).toHaveTextContent("Bullet train to Kyoto"));
    fireEvent.click(days().getByRole("button", { name: "Previous day" }));
    await waitFor(() => expect(dayHeading()).toHaveTextContent("Shibuya and Harajuku"));
  });

  describe("opening during the trip", () => {
    beforeAll(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
    });
    afterAll(() => {
      vi.useRealTimers();
    });
    const on = (y, m, d) => vi.setSystemTime(new Date(y, m - 1, d, 12));

    test("opens on today's day", () => {
      on(2030, 4, 2);
      renderAt();
      expect(dayHeading()).toHaveTextContent("Shibuya and Harajuku");
    });

    test("opens on day 1 before and after the trip", () => {
      on(2030, 3, 31);
      const { unmount } = renderAt();
      expect(dayHeading()).toHaveTextContent("Arrival in Asakusa");
      unmount();
      on(2030, 4, 10);
      renderAt();
      expect(dayHeading()).toHaveTextContent("Arrival in Asakusa");
    });

    test("a day in the link wins, and you can still go back to day 1", async () => {
      on(2030, 4, 2);
      const { unmount } = renderAt("/trip/t1?day=3");
      expect(dayHeading()).toHaveTextContent("Bullet train to Kyoto");
      unmount();
      renderAt();
      fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
      await waitFor(() => expect(dayHeading()).toHaveTextContent("Arrival in Asakusa"));
      expect(location.search).toBe("?day=1");
    });
  });

  test("?day= and ?section= open straight on a day or section", () => {
    renderAt("/trip/t1?day=2");
    expect(dayHeading()).toHaveTextContent("Shibuya and Harajuku");
  });

  test("section tabs are always visible and switch panels", async () => {
    renderAt();
    fireEvent.click(screen.getByRole("button", { name: "Food map" }));
    expect(await screen.findByRole("heading", { name: "Food near Day 1’s stops" })).toBeInTheDocument();
    // The city-wide list is one tap away
    expect(screen.queryByText("Food panel")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Show top food spots across/ }));
    expect(screen.getByText("Food panel")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Trip map" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Trip section" })).toHaveClass("md:col-span-2");
    expect(screen.getByRole("navigation", { name: "Days" })).toBeInTheDocument();
    expect(location.search).toBe("?section=food");
    fireEvent.click(screen.getByRole("button", { name: "Itinerary" }));
    await waitFor(() => expect(dayHeading()).toHaveTextContent("Arrival in Asakusa"));
  });

  test("the Photos tab opens the shared album with the trip's days", async () => {
    renderAt("/trip/t1", "guest");
    fireEvent.click(screen.getByRole("button", { name: "Photos" }));
    expect(await screen.findByText("Photos panel (3 days)")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Trip section" })).toHaveClass("md:col-span-5");
    expect(screen.queryByRole("navigation", { name: "Days" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Trip map" })).toBeNull();
    expect(location.search).toBe("?section=photos");
    fireEvent.click(screen.getByRole("button", { name: "Travel crew" }));
    expect(await screen.findByText("Crew panel")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Trip section" })).toHaveClass("md:col-span-5");
    expect(screen.queryByRole("navigation", { name: "Days" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Trip map" })).toBeNull();
  });

  test("partners and guests get their own reservations tab and no organizer panel", async () => {
    renderAt("/trip/t1?section=reservations", "member");
    expect(screen.getByRole("button", { name: "My reservations" })).toBeInTheDocument();
    expect(await screen.findByText("My reservations panel")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Trip map" })).toBeInTheDocument();
    expect(screen.queryByText("Reservations panel")).toBeNull();
  });

  test("a trip in your own country is named after its cities", () => {
    auth.user = { id: "me", user_metadata: { home_country: "Japan" } };
    renderAt();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("3 days in Tokyo & Kyoto");
    auth.user = { id: "me" };
  });

  test("swiping the plan changes day", async () => {
    renderAt();
    const plan = screen.getByRole("heading", { name: "The plan" }).closest('[aria-label="Day itinerary"]');
    fireEvent.touchStart(plan, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(plan, { changedTouches: [{ clientX: 150, clientY: 110 }] });
    await waitFor(() => expect(dayHeading()).toHaveTextContent("Shibuya and Harajuku"));
  });

  test("each day has a link to its food spots, opening the Food tab on that day", async () => {
    renderAt("/trip/t1?day=2");
    fireEvent.click(screen.getByRole("button", { name: /Check local food spots/ }));
    expect(await screen.findByRole("heading", { name: "Food near Day 2’s stops" })).toBeInTheDocument();
    expect(location.search).toBe("?day=2&section=food");
  });

  test("the Food map filters the map and the list by stop and distance, on Update", async () => {
    renderAt("/trip/t1?section=food&day=1");
    const map = () => screen.getByTestId("map").textContent;
    const shown = () => screen.queryAllByRole("list", { name: /Places to eat near/ }).map((l) => within(l).getAllByRole("listitem").map((li) => li.querySelector("p").textContent));
    expect(map()).toBe("6 pins"); // hotel, 2 stops, 3 places to eat
    expect(shown()).toEqual([["Near Cafe", "Far Soba"], ["Tower Ramen"]]);

    const filters = within(screen.getByRole("form", { name: "Food map filters" }));
    const update = filters.getByRole("button", { name: /Update map/ });
    expect(update).toBeDisabled();

    // Only stop 2: nothing changes until Update
    fireEvent.change(filters.getByRole("combobox", { name: "Stops" }), { target: { value: "b" } });
    expect(map()).toBe("6 pins");
    fireEvent.click(update);
    expect(map()).toBe("2 pins"); // the stop and its one place, no hotel
    expect(shown()).toEqual([["Tower Ramen"]]);

    // Every stop, within 0.5 mi / 500 m
    fireEvent.change(filters.getByRole("combobox", { name: "Stops" }), { target: { value: "all" } });
    const distance = filters.getByRole("combobox", { name: "Distance" });
    fireEvent.change(distance, { target: { value: distance.options[2].value } });
    fireEvent.click(update);
    expect(shown()).toEqual([["Near Cafe"], ["Tower Ramen"]]);
    expect(map()).toBe("5 pins");

    // Just the map
    fireEvent.click(filters.getByRole("button", { name: /Hide list/ }));
    expect(shown()).toEqual([]);
    expect(screen.getByTestId("map")).toBeInTheDocument();
    fireEvent.click(filters.getByRole("button", { name: /Show list/ }));
    expect(shown()).toHaveLength(2);
  });

  test("panning the map on a phone doesn't change day", () => {
    renderAt();
    const map = screen.getByTestId("map");
    fireEvent.touchStart(map, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(map, { changedTouches: [{ clientX: 150, clientY: 110 }] });
    expect(dayHeading()).toHaveTextContent("Arrival in Asakusa");
  });
});
