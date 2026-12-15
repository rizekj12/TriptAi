// @vitest-environment jsdom
// Food near each stop of a day (issue #158)
import React from "react";
import { describe, test, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const load = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false, isError: false, variables: undefined, error: null }));
vi.mock("../../../hooks/useTrips", () => ({ useLoadDayFood: () => load }));
const api = vi.hoisted(() => ({ getFoodPlaceDetails: vi.fn() }));
vi.mock("../../../utils/aiService", () => api);
const auth = vi.hoisted(() => ({ user: { id: "u1" } }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => auth }));

const DayFoodPanel = (await import("../DayFoodPanel")).default;
const { formatDistance } = await import("../../../utils/helpers");

const day = { key: "d1", markers: ["a", "b", "c"] };
const spots = {
  a: { title: "Senso-ji", coords: [35.71, 139.79] },
  b: { title: "Skytree", coords: [35.71, 139.81] },
  c: { title: "Somewhere vague", coords: null },
};
const place = (name, km, extra = {}) => ({ name, cuisine: "Ramen", price: "$", km, coords: [35.7, 139.8], source: "ai", ...extra });

const show = (props) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DayFoodPanel tripId="t1" day={day} n={2} city="Tokyo" spots={spots} {...props} />
    </QueryClientProvider>
  );

beforeEach(() => {
  api.getFoodPlaceDetails.mockReset();
  auth.user = { id: "u1" };
  Object.assign(load, { isPending: false, isError: false, variables: undefined, error: null });
  load.mutate.mockReset();
});

describe("DayFoodPanel", () => {
  test("lists each stop in order with its places to eat and their distances", () => {
    show({
      nearbyFood: {
        a: { spots: [place("Near Cafe", 0.12, { description: "Great matcha." }), place("Soba Shop", 0.6, { source: "map", price: undefined })] },
        b: { spots: [] },
      },
    });
    expect(screen.getByRole("heading", { name: "Food near Day 2’s stops" })).toBeInTheDocument();
    const groups = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(groups).toEqual(["1NearSenso-ji", "2NearSkytree", "3NearSomewhere vague"]);

    const near = within(screen.getByRole("list", { name: "Places to eat near Senso-ji" }));
    expect(near.getAllByRole("listitem").map((li) => li.querySelector("p").textContent)).toEqual(["Near Cafe", "Soba Shop"]);
    expect(near.getByText(formatDistance(0.12))).toBeInTheDocument(); // "<0.1 mi" or "100 m", by locale
    expect(near.getByText("Great matcha.")).toBeInTheDocument();
    expect(near.getByText(/nearby on the map/)).toBeInTheDocument();
    expect(near.getAllByRole("button", { name: /Details & links/ })).toHaveLength(2);

    expect(screen.getByText("No places to eat found within a short walk.")).toBeInTheDocument();
    expect(screen.getByText(/isn’t on the map/)).toBeInTheDocument();
  });

  test("the organizer's first visit looks up the stops without a list, once", () => {
    const { rerender } = show({ nearbyFood: { a: { spots: [] } }, canLoad: true });
    expect(load.mutate).toHaveBeenCalledTimes(1);
    expect(load.mutate).toHaveBeenCalledWith({ dayKey: "d1" });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <DayFoodPanel tripId="t1" day={day} n={2} city="Tokyo" spots={spots} nearbyFood={{ a: { spots: [] } }} canLoad />
      </QueryClientProvider>
    );
    expect(load.mutate).toHaveBeenCalledTimes(1);
  });

  test("no lookup when every stop on the map has a list, or for travel partners", () => {
    show({ nearbyFood: { a: { spots: [] }, b: { spots: [] } }, canLoad: true });
    show({ nearbyFood: {}, canLoad: false });
    expect(load.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(/appear here once the organizer opens it/)).toBeInTheDocument();
  });

  test("shows progress, and a failure can be retried", () => {
    Object.assign(load, { isPending: true, variables: { dayKey: "d1" } });
    const { unmount } = show({ nearbyFood: {}, canLoad: true });
    expect(screen.getByRole("status")).toHaveTextContent(/Finding places to eat/);
    unmount();

    Object.assign(load, { isPending: false, isError: true, error: new Error("Daily limit reached"), variables: { dayKey: "d1" } });
    show({ nearbyFood: {}, canLoad: true });
    expect(screen.getByText("Daily limit reached")).toBeInTheDocument();
    load.mutate.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    expect(load.mutate).toHaveBeenCalledWith({ dayKey: "d1" });
  });

  test("Details & links opens the place with its hours and contact info from the map, and links", async () => {
    api.getFoodPlaceDetails.mockResolvedValue({
      hours: "Mo-Su 11:00-22:00",
      website: "https://nearcafe.jp/",
      phone: "+81 3-0000-0000",
      diet: ["Vegan options"],
      features: ["Takeaway"],
      photo: { url: "https://upload.wikimedia.org/near-cafe.jpg", credit: "Jim", license: "CC BY-SA 4.0", source: "https://commons.wikimedia.org/wiki/File:Near.jpg" },
    });
    show({ nearbyFood: { a: { spots: [place("Near Cafe", 0.12, { description: "Great matcha.", address: "Asakusa 1" })] } } });
    fireEvent.click(screen.getByRole("button", { name: /Details & links/ }));

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Near Cafe" })).toBeInTheDocument();
    expect(dialog.getByText(/from stop 1, Senso-ji/)).toBeInTheDocument();
    expect(dialog.getByText("Asakusa 1")).toBeInTheDocument();
    expect(await dialog.findByText("Hours")).toBeInTheDocument();
    expect(dialog.getByText(/^Mon–Sun/)).toBeInTheDocument();
    expect(dialog.getByText("Vegan options")).toBeInTheDocument();
    expect(dialog.getByText("Takeaway")).toBeInTheDocument();
    expect(dialog.getByRole("img", { name: "Near Cafe" })).toHaveAttribute("src", "https://upload.wikimedia.org/near-cafe.jpg");
    expect(dialog.getByText(/Photo: Jim, CC BY-SA 4.0/)).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: "Wikimedia Commons" })).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:Near.jpg");
    expect(api.getFoodPlaceDetails).toHaveBeenCalledWith(expect.objectContaining({ name: "Near Cafe", coords: [35.7, 139.8] }));

    const walk = new URL(dialog.getByRole("link", { name: /Walk here/ }).getAttribute("href"));
    expect(walk.searchParams.get("origin")).toBe("35.71,139.79");
    expect(dialog.getByRole("link", { name: /Google Maps/ })).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: /Apple Maps/ })).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: /Website/ })).toHaveAttribute("href", "https://nearcafe.jp/");
    expect(dialog.getByRole("link", { name: /Call/ })).toHaveAttribute("href", "tel:+81300000000");

    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  test("a place the map knows nothing about still gets the map links", async () => {
    api.getFoodPlaceDetails.mockResolvedValue(null);
    show({ nearbyFood: { a: { spots: [place("Near Cafe", 0.12)] } } });
    fireEvent.click(screen.getByRole("button", { name: /Details & links/ }));
    expect(await screen.findByText(/no hours or contact info/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Google Maps/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Website/ })).not.toBeInTheDocument();
  });

  test("signed-out viewers get the place and its links without a lookup", () => {
    auth.user = null;
    show({ nearbyFood: { a: { spots: [place("Near Cafe", 0.12)] } } });
    fireEvent.click(screen.getByRole("button", { name: /Details & links/ }));
    expect(screen.getByRole("link", { name: /Walk here/ })).toBeInTheDocument();
    expect(api.getFoodPlaceDetails).not.toHaveBeenCalled();
  });
});
