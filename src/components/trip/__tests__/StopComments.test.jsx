// @vitest-environment jsdom
// Likes and comments on itinerary stops: shown on every trip the viewer is signed in on,
// with the real hooks and the server calls mocked.
import React from "react";
import { describe, test, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({
  getCollab: vi.fn(),
  voteOn: vi.fn(),
  addComment: vi.fn(),
  deleteComment: vi.fn(),
  suggestStop: vi.fn(),
  answerSuggestion: vi.fn(),
  withdrawSuggestion: vi.fn(),
  setCrewRole: vi.fn(),
  searchPlaces: vi.fn(),
  regenerateTripDay: vi.fn(),
  editTripItinerary: vi.fn(),
}));
vi.mock("../../../utils/aiService", () => api);
vi.mock("../../../utils/trips", () => ({ editItinerary: vi.fn() }));
vi.mock("../../../context/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));

const DayDetails = (await import("../DayDetails")).default;

const day = { key: "d1", city: "Tokyo", title: "One", markers: ["a", "b"], notes: [] };
const spots = { a: { title: "Senso-ji" }, b: { title: "Skytree" } };
const comment = (id, body, extra = {}) => ({ id, name: "Ana", isYou: false, body, createdAt: new Date().toISOString(), canDelete: false, ...extra });

function setup(collab) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  qc.setQueryData(["collab", "t1"], collab);
  const Wrapped = () => <DayDetails day={day} spots={spots} tripId="t1" collab={qc.getQueryData(["collab", "t1"])} />;
  const view = render(<QueryClientProvider client={qc}><Wrapped /></QueryClientProvider>);
  const rerender = () => view.rerender(<QueryClientProvider client={qc}><Wrapped /></QueryClientProvider>);
  return { qc, rerender };
}
const solo = (extra = {}) => ({ role: "owner", crewSize: 1, votes: { stop: {}, food: {} }, comments: { stop: {}, food: {} }, suggestions: [], ...extra });
const stop = (title) => screen.getByText(title).closest("li");

beforeEach(() => vi.clearAllMocks());

describe("likes and comments on stops", () => {
  test("show on a trip nobody else has joined yet", () => {
    setup(solo());
    expect(within(stop("Senso-ji")).getByRole("button", { name: "Thumbs up Senso-ji" })).toBeInTheDocument();
    expect(within(stop("Senso-ji")).getByRole("button", { name: "Show comments on Senso-ji" })).toBeInTheDocument();
  });

  test("not shown without collab data (guests)", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DayDetails day={day} spots={spots} tripId="t1" />
      </QueryClientProvider>
    );
    expect(screen.queryByRole("button", { name: /Thumbs up/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /comments on/ })).toBeNull();
  });

  test("opens a stop's thread and shows its comments", () => {
    setup(solo({ comments: { stop: { a: [comment("c1", "Go early, it gets busy")] }, food: {} } }));
    const button = within(stop("Senso-ji")).getByRole("button", { name: "Show comments on Senso-ji (1)" });
    expect(button).toHaveTextContent("1");
    fireEvent.click(button);
    const thread = screen.getByRole("list", { name: "Comments on Senso-ji" });
    expect(within(thread).getByText("Go early, it gets busy")).toBeInTheDocument();
    expect(within(thread).getByText("Ana")).toBeInTheDocument();
    expect(within(thread).queryByRole("button", { name: /Delete/ })).toBeNull();
  });

  test("posting a comment sends it and clears the box", async () => {
    api.addComment.mockResolvedValue(comment("c2", "Bring cash", { isYou: true, canDelete: true }));
    api.getCollab.mockResolvedValue(solo({ comments: { stop: { b: [comment("c2", "Bring cash", { isYou: true, canDelete: true })] }, food: {} } }));
    const { qc } = setup(solo());
    fireEvent.click(within(stop("Skytree")).getByRole("button", { name: "Show comments on Skytree" }));
    const box = screen.getByRole("textbox", { name: "Comment on Skytree" });
    fireEvent.change(box, { target: { value: "  Bring cash " } });
    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
    await waitFor(() => expect(api.addComment).toHaveBeenCalledWith("t1", { target: "stop", key: "b", body: "Bring cash" }));
    await waitFor(() => expect(box).toHaveValue(""));
    expect(qc.getQueryData(["collab", "t1"]).comments.stop.b.map((c) => c.body)).toEqual(["Bring cash"]);
  });

  test("you can delete your own comment", async () => {
    api.deleteComment.mockResolvedValue({ ok: true });
    api.getCollab.mockResolvedValue(solo());
    const { qc } = setup(solo({ comments: { stop: { a: [comment("c3", "Mine", { isYou: true, canDelete: true })] }, food: {} } }));
    fireEvent.click(within(stop("Senso-ji")).getByRole("button", { name: /Show comments on Senso-ji/ }));
    fireEvent.click(screen.getByRole("button", { name: "Delete your comment" }));
    await waitFor(() => expect(api.deleteComment).toHaveBeenCalledWith("t1", "c3"));
    expect(qc.getQueryData(["collab", "t1"]).comments.stop.a).toEqual([]);
  });
});
