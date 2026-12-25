// @vitest-environment jsdom
// The chat questionnaire: the assistant asks the old form's questions one at a time, answers
// are taps or small inline cards, and it sends the same form data the old form did (Quick vs
// Detailed plans, "No preference", old drafts, Edit from the review)
import { describe, test, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../../hooks/useProfile", () => ({
  useProfile: () => ({ isLoading: false, data: { accessibility_needs: ["Vegan", "Limited walking"] } }),
}));
vi.mock("../DestinationPicker", () => ({
  default: ({ value, onChange }) => (
    <button type="button" onClick={() => onChange("Japan")}>{value || "Pick Japan"}</button>
  ),
}));
vi.mock("../../../utils/intakeChat", () => ({ startIntakeChat: vi.fn(), sendIntakeTurn: vi.fn(), commentOnPick: vi.fn() }));
const { startIntakeChat, sendIntakeTurn, commentOnPick } = await import("../../../utils/intakeChat");
const TripQuestionnaire = (await import("../TripQuestionnaire")).default;

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

// A draft saved before issue #90: no `preferences` at all
const oldDraft = () => ({
  country: "Japan",
  cities: [{ name: "Tokyo", checkIn: "2030-04-01", checkOut: "2030-04-04", homebaseType: "skip", hotel: { name: "", address: "" }, customAddress: "" }],
  travelStyle: "flexible",
  vacationType: "balanced",
  reservations: { flights: [], hotels: [] },
});

// Comments on picks are tested on their own (they arrive a moment later)
const setup = (initialFormData = null, { pickComments = false } = {}) => {
  const onComplete = vi.fn();
  render(
    <MemoryRouter>
      <TripQuestionnaire initialFormData={initialFormData} onComplete={onComplete} onHome={vi.fn()} isGenerating={false} botDelay={0} pickComments={pickComments} />
    </MemoryRouter>
  );
  return onComplete;
};
const tap = (name) => fireEvent.click(screen.getByRole("button", { name }));
const generate = () => tap(/Generate Itinerary/);
const editCard = (title) =>
  fireEvent.click(within(screen.getByRole("heading", { name: title }).closest("div.border-2")).getByRole("button", { name: /Edit/ }));

// Travel style and vacation type are asked together
const pickStyle = (style, type) => {
  tap(style);
  tap(type);
  tap("Done");
};

// Plan choice, destination, Tokyo and its dates
const startTrip = (plan) => {
  tap(plan);
  tap("Pick Japan");
  tap("Send");
  fireEvent.change(screen.getByLabelText("City name"), { target: { value: "Tokyo" } });
  tap("Send");
  fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2030-04-01" } });
  fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2030-04-04" } });
  tap("Send");
};

describe("TripQuestionnaire chat", () => {
  test("a Quick plan asks only the essentials and sends the form data", () => {
    const onComplete = setup();
    expect(screen.getByText(/I am happy to help plan your next trip/)).toBeInTheDocument();
    startTrip(/in a hurry/);
    // Where they're staying comes right after the city's dates
    expect(screen.getByText(/Where are you staying in Tokyo/)).toBeInTheDocument();
    tap("Not booked yet");
    tap("No thanks"); // hotel suggestions
    tap("No, that's all");
    expect(screen.getByText(/Flights booked yet/)).toBeInTheDocument();
    tap("Not yet");
    pickStyle("Flexible", "Balanced");

    // Straight to the review: no detailed questions in a Quick plan
    expect(screen.queryByText(/Who's coming with you/)).toBeNull();
    generate();
    const sent = onComplete.mock.calls[0][0];
    expect(sent.country).toBe("Japan");
    expect(sent.cities).toHaveLength(1);
    expect(sent.cities[0]).toMatchObject({ name: "Tokyo", checkIn: "2030-04-01", checkOut: "2030-04-04", homebaseType: "skip" });
    expect(sent.travelStyle).toBe("flexible");
    expect(sent.vacationType).toBe("balanced");
    expect(sent.preferences.planDetail).toBe("quick");
  });

  test("answers show as chat bubbles", () => {
    setup();
    startTrip(/in a hurry/);
    expect(screen.getByText("I'm in a hurry")).toBeInTheDocument();
    expect(screen.getByText("Tokyo")).toBeInTheDocument();
    expect(screen.getByText("Apr 1 to Apr 4")).toBeInTheDocument();
  });

  test("dates must be in order before they can be sent", () => {
    setup();
    tap(/in a hurry/);
    tap("Pick Japan");
    tap("Send");
    fireEvent.change(screen.getByLabelText("City name"), { target: { value: "Tokyo" } });
    tap("Send");
    fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2030-04-05" } });
    fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2030-04-02" } });
    expect(screen.getByText("Check-out must be after check-in.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  test("a second city gets its own name, dates and stay questions", () => {
    const onComplete = setup();
    startTrip(/in a hurry/);
    tap("Not booked yet");
    tap("No thanks"); // hotel suggestions
    tap("Add another city");
    expect(screen.getByText("Where to after that?")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("City name"), { target: { value: "Kyoto" } });
    tap("Send");
    fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2030-04-04" } });
    fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2030-04-07" } });
    tap("Send");
    expect(screen.getByText(/Where are you staying in Kyoto/)).toBeInTheDocument();
    tap("Not booked yet");
    tap("No thanks"); // hotel suggestions
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    generate();
    expect(onComplete.mock.calls[0][0].cities.map((c) => c.name)).toEqual(["Tokyo", "Kyoto"]);
  });

  test("an old draft opens on the review as a Detailed plan, with everything No preference", () => {
    const onComplete = setup(oldDraft());
    expect(screen.getByText(/welcome back/)).toBeInTheDocument();
    expect(screen.getAllByText("No preference").length).toBeGreaterThan(10);
    generate();
    const { preferences } = onComplete.mock.calls[0][0];
    expect(preferences.planDetail).toBe("detailed");
    expect(preferences.budget.noPreference).toBe(true);
    expect(preferences.interests.noPreference).toBe(true);
  });

  test("Edit on the review asks that part again, with who's going asked together", () => {
    const onComplete = setup(oldDraft());
    editCard("Who's going & budget");
    expect(screen.getByText(/let's update who's going & budget/)).toBeInTheDocument();
    // Group, travelers and pets are one card with one Done
    tap("Couple");
    tap("More adults");
    tap("Yes");
    tap("Done");
    expect(screen.getByText("Couple · 3 adults · with a pet")).toBeInTheDocument();
    tap("No preference"); // budget
    expect(screen.getByText(/what kind of spot are you after/)).toBeInTheDocument();
    tap("Skip these"); // lodging: the stay isn't booked yet
    tap("No preference"); // splurge or save
    generate();
    const { preferences } = onComplete.mock.calls[0][0];
    expect(preferences.groupType).toEqual({ value: "couple", noPreference: false });
    expect(preferences.travelers).toEqual({ value: { kids: 0, teens: 0, adults: 3, seniors: 0 }, noPreference: false });
    expect(preferences.pets).toBe(true);
    expect(preferences.budget.noPreference).toBe(true);
  });

  test("a combined card left blank is all No preference", () => {
    const onComplete = setup(oldDraft());
    editCard("Who's going & budget");
    tap("Skip these");
    expect(screen.getByRole("button", { name: "Change answer: No preference" })).toBeInTheDocument();
    tap("No preference");
    tap("Skip these");
    tap("No preference");
    generate();
    const { preferences } = onComplete.mock.calls[0][0];
    expect(preferences.groupType.noPreference).toBe(true);
    expect(preferences.travelers.noPreference).toBe(true);
    expect(preferences.pets).toBe(false);
  });

  test("tapping an earlier answer asks it again", () => {
    const onComplete = setup();
    startTrip(/in a hurry/);
    tap("Not booked yet");
    tap("No thanks"); // hotel suggestions
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    fireEvent.click(screen.getByRole("button", { name: "Change answer: Flexible · Balanced" }));
    pickStyle("Night owl", "Adventure");
    generate();
    expect(onComplete.mock.calls[0][0].travelStyle).toBe("night_owl");
  });

  test("a hotel's name is enough, and an Airbnb's or friends' address is optional", () => {
    const onComplete = setup();
    startTrip(/in a hurry/);
    expect(screen.getByRole("group", { name: "Where you're staying" })).toHaveTextContent("A hotelAn Airbnb or rentalFriends or familyNot booked yet");
    tap("A hotel");
    expect(screen.getByText("Which hotel in Tokyo? Search for it, or just type the name.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Hotel name"), { target: { value: "Hotel Gracery" } });
    tap("Send");
    tap("Add another city");
    fireEvent.change(screen.getByLabelText("City name"), { target: { value: "Kyoto" } });
    tap("Send");
    fireEvent.change(screen.getByLabelText("Check-in"), { target: { value: "2030-04-04" } });
    fireEvent.change(screen.getByLabelText("Check-out"), { target: { value: "2030-04-07" } });
    tap("Send");
    tap("An Airbnb or rental");
    expect(screen.getByText(/Got your Airbnb's address\? Totally optional/)).toBeInTheDocument();
    tap("Skip");
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    // In the answers and on the review
    expect(screen.getAllByText("Hotel Gracery")).toHaveLength(2);
    expect(screen.getAllByText("An Airbnb or rental")).toHaveLength(2);
    expect(screen.getByText("No address added")).toBeInTheDocument();
    generate();
    const [tokyo, kyoto] = onComplete.mock.calls[0][0].cities;
    expect(tokyo).toMatchObject({ homebaseType: "hotel", hotel: { name: "Hotel Gracery", address: "" } });
    expect(kyoto).toMatchObject({ homebaseType: "custom", customKind: "rental", customAddress: "" });
  });

  test("when every stay is booked, the budget leaves lodging out and no lodging questions are asked", () => {
    const draft = oldDraft();
    draft.cities[0] = { ...draft.cities[0], homebaseType: "custom", customKind: "friends", customAddress: "" };
    setup(draft);
    editCard("Who's going & budget");
    tap("Skip these"); // who's going
    expect(screen.getByText(/Your stays are sorted 🙌 Roughly what do you want to spend on the rest/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lodging" })).toBeNull();
    expect(screen.getByRole("button", { name: "Food" })).toBeInTheDocument();
    tap("No preference"); // budget
    // Straight to splurge or save (no lodging question), also without lodging
    expect(screen.getByText("Anything you want to splurge on, or keep cheap?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lodging" })).toBeNull();
  });

  test("interests cycle through some, a lot and must, and profile needs are mentioned", () => {
    const onComplete = setup(oldDraft());
    editCard("Interests & food");
    const food = () => screen.getByRole("button", { name: /^Food & drink/ });
    fireEvent.click(food());
    fireEvent.click(food());
    expect(food()).toHaveAccessibleName("Food & drink: A lot");
    tap("Done");
    tap("Skip these"); // sights, must-dos, avoid
    // Dining style, adventurousness and food tours are one card
    expect(screen.getByText(/dietary needs from your profile \(Vegan\)/)).toBeInTheDocument();
    tap("Street food");
    tap("Try everything");
    tap("Yes");
    tap("Done");
    generate();
    const { preferences } = onComplete.mock.calls[0][0];
    expect(preferences.interests).toEqual({ value: { food: 2 }, noPreference: false });
    expect(preferences.diningStyle).toEqual({ value: "street", noPreference: false });
    expect(preferences.foodAdventure).toEqual({ value: 5, noPreference: false });
    expect(preferences.foodExperiences).toBe(true);
    expect(preferences.mustDo.noPreference).toBe(true);
  });
});

// Typing to the AI trip planner (issue #113). The server is mocked: these check what's sent,
// how the AI's updates fill the trip in, and the limits.
describe("TripQuestionnaire typing to the AI", () => {
  const reply = (over = {}) => ({ reply: "Lovely!", choices: [], updates: {}, changed: [], onTopic: true, paused: false, turnsLeft: 39, wrapUp: false, ...over });
  const type = (text) => {
    fireEvent.change(screen.getByLabelText("Message your trip planner"), { target: { value: text } });
    tap("Send message");
  };

  beforeEach(() => {
    startIntakeChat.mockReset().mockResolvedValue({ chatId: "chat-1", turnsLeft: 40 });
    sendIntakeTurn.mockReset();
  });

  test("what's typed fills the trip in, and the questions it covered are skipped", async () => {
    sendIntakeTurn.mockResolvedValue(reply({
      reply: "Tokyo in April is cherry blossom season! 🌸",
      updates: { country: "Japan", cities: [{ name: "Tokyo", check_in: "2030-04-01", check_out: "2030-04-04", stay: null }], travel_style: "early_bird" },
    }));
    const onComplete = setup();
    type("Japan! Tokyo from April 1 to 4, 2030. We're early birds");

    expect(await screen.findByText(/cherry blossom season/)).toBeInTheDocument();
    expect(screen.getByText("Japan! Tokyo from April 1 to 4, 2030. We're early birds")).toBeInTheDocument();
    expect(startIntakeChat).toHaveBeenCalledWith(null);
    const [chatId, body] = sendIntakeTurn.mock.calls[0];
    expect(chatId).toBe("chat-1");
    expect(body.text).toBe("Japan! Tokyo from April 1 to 4, 2030. We're early birds");
    expect(body.remaining.slice(0, 2)).toEqual(["plan", "country"]);
    expect(body.recent).toEqual([{ role: "assistant", text: expect.stringMatching(/Do you already know where/) }]);

    // Country, Tokyo and its dates are in: next is where they're staying there
    expect(screen.getByText(/Where are you staying in Tokyo/)).toBeInTheDocument();
    tap("Not booked yet");
    tap("No thanks"); // hotel suggestions
    tap("No, that's all");
    // A detailed plan (typing counts as one): its travel-day details come next
    expect(screen.getByText(/about your travel days/)).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("typing an answer to a question with its own form (driving, not flying) moves on from it", async () => {
    sendIntakeTurn.mockResolvedValue(reply({ reply: "A road trip, nice.", skipsCurrent: true }));
    setup();
    startTrip(/in a hurry/);
    tap("Not booked yet");
    tap("No thanks"); // hotel suggestions
    tap("No, that's all");
    expect(screen.getByText(/Flights booked yet/)).toBeInTheDocument();
    type("We're driving");

    expect(await screen.findByText("A road trip, nice.")).toBeInTheDocument();
    expect(sendIntakeTurn.mock.calls[0][1].remaining[0]).toBe("flights");
    // The flights form is gone and the next question is asked
    expect(screen.queryByRole("button", { name: "Not yet" })).toBeNull();
    expect(screen.getByText(/How do you like to travel/)).toBeInTheDocument();
  });

  test("a side question keeps the question it interrupted, and the AI's suggestions send as messages", async () => {
    sendIntakeTurn
      .mockResolvedValueOnce(reply({ reply: "Somewhere warm in March? A few ideas:", choices: ["Mexico", "Thailand"] }))
      .mockResolvedValueOnce(reply({ reply: "Thailand it is!", updates: { country: "Thailand" } }));
    setup();
    tap("Help me choose");
    expect(screen.getByText(/I'll throw out a few places/)).toBeInTheDocument();
    type("Somewhere warm in March");

    expect(await screen.findByText("Somewhere warm in March? A few ideas:")).toBeInTheDocument();
    // The country question isn't asked again, and its control is still there
    expect(screen.getAllByText(/I'll throw out a few places/)).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Pick Japan" })).toBeInTheDocument();

    tap("Thailand");
    expect(await screen.findByText("Thailand it is!")).toBeInTheDocument();
    const [, body] = sendIntakeTurn.mock.calls[1];
    expect(body.text).toBe("Thailand");
    // Only what came after the last typed message goes along
    expect(body.recent).toEqual([]);
    expect(screen.getByText("Where in Thailand are you starting?")).toBeInTheDocument();
  });

  test("off topic too often pauses typing until an answer is tapped", async () => {
    sendIntakeTurn.mockResolvedValue(reply({ reply: "Let's get back to your trip!", paused: true, onTopic: false }));
    setup();
    type("Tell me a joke");
    expect(await screen.findByText("Let's get back to your trip!")).toBeInTheDocument();
    expect(screen.getByLabelText("Message your trip planner")).toBeDisabled();

    tap(/in a hurry/);
    expect(screen.getByLabelText("Message your trip planner")).not.toBeDisabled();
  });

  test("today's limit is explained and the trip can still be finished by tapping", async () => {
    sendIntakeTurn.mockRejectedValue(Object.assign(new Error("You've reached today's limit for chatting with your trip planner."), {
      status: 429,
      data: { limit: "daily", hours: 3 },
    }));
    setup();
    type("Japan please");
    expect(await screen.findByText(/today's limit/)).toBeInTheDocument();
    expect(screen.getByLabelText("Message your trip planner")).toBeDisabled();
    startTrip(/in a hurry/);
    expect(screen.getByText(/Where are you staying in Tokyo/)).toBeInTheDocument();
  });

  test("when sending fails, the message goes back in the box to try again", async () => {
    sendIntakeTurn.mockRejectedValue(Object.assign(new Error("The planner couldn't answer just now."), { status: 502, data: {} }));
    setup();
    type("Japan please");
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't answer just now");
    await waitFor(() => expect(screen.getByLabelText("Message your trip planner")).toHaveValue("Japan please"));
    expect(screen.queryByText("Japan please", { selector: "div" })).not.toBeInTheDocument();
  });

  test("not booked yet: hotel suggestions for the area and price range they pick", async () => {
    const idea = { name: "Hotel Gracery Shinjuku", city: "Tokyo", address: "1-19-1 Kabukicho, Tokyo", coords: [35.69, 139.7], website: null, mapsUrl: "https://maps", infoUrl: "https://info" };
    sendIntakeTurn.mockResolvedValueOnce(reply({ reply: "Here are a few lively picks:", hotelIdeas: [idea] }));
    const onComplete = setup();
    startTrip(/in a hurry/);
    tap("Not booked yet");
    expect(screen.getByText("No worries! Want a few hotel ideas for Tokyo?")).toBeInTheDocument();
    tap("Yes, suggest some");
    expect(screen.getByText("On it. What kind of place are you after in Tokyo?")).toBeInTheDocument();
    tap("Near nightlife");
    tap("Mid-range");
    tap("Done");

    // Sent to the AI for them
    expect(await screen.findByText("Here are a few lively picks:")).toBeInTheDocument();
    expect(screen.getByText("Can you suggest a few mid-range hotels in Tokyo, near the nightlife?")).toBeInTheDocument();
    const [, body] = sendIntakeTurn.mock.calls[0];
    expect(body.text).toBe("Can you suggest a few mid-range hotels in Tokyo, near the nightlife?");
    expect(body.recent).toEqual(expect.arrayContaining([{ role: "assistant", text: "No worries! Want a few hotel ideas for Tokyo?" }, { role: "user", text: "Mid-range · Near nightlife" }]));

    // The next question still comes after the ideas
    expect(screen.getByText("Anywhere else on this trip?")).toBeInTheDocument();
    tap("Choose Hotel Gracery Shinjuku");
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    generate();
    expect(onComplete.mock.calls[0][0].cities[0]).toMatchObject({ homebaseType: "hotel", hotel: { name: "Hotel Gracery Shinjuku" } });
  });

  test("hotel suggestions for a detailed plan answer the lodging questions too", async () => {
    sendIntakeTurn.mockResolvedValue(reply({ reply: "Ideas:", hotelIdeas: [] }));
    const onComplete = setup();
    startTrip(/I know where/);
    tap("Not booked yet");
    tap("Yes, suggest some");
    tap("Quiet, outside the center");
    tap("Budget 💸");
    tap("Done");
    expect(await screen.findByText("Ideas:")).toBeInTheDocument();
    expect(sendIntakeTurn.mock.calls[0][1].text).toBe("Can you suggest a few budget hotels in Tokyo, in a quiet area outside the center?");
    tap("No, that's all");
    tap("Skip these"); // travel days
    tap("Not yet");
    tap("Skip these"); // who's going
    tap("No preference"); // budget
    // No lodging question: straight to splurge or save
    expect(screen.getByText("Anything you want to splurge on, or keep cheap?")).toBeInTheDocument();
    expect(onComplete).not.toHaveBeenCalled();
  });

  test("a hotel named in the chat skips the hotel questions", async () => {
    const tokyo = (hotel) => ({ cities: [{ name: "Tokyo", check_in: null, check_out: null, stay: null, ...hotel }] });
    sendIntakeTurn
      .mockResolvedValueOnce(reply({ reply: "Park Hyatt Tokyo is a classic.", updates: tokyo({ hotel: "Park Hyatt Tokyo", hotel_address: "3-7-1-2 Nishi-Shinjuku, Tokyo", hotel_coords: [35.685, 139.691] }) }));
    const onComplete = setup();
    startTrip(/in a hurry/);
    expect(screen.getByText(/Where are you staying in Tokyo/)).toBeInTheDocument();
    type("Let's do the Park Hyatt Tokyo");
    expect(await screen.findByText("Park Hyatt Tokyo is a classic.")).toBeInTheDocument();
    // Straight on: nothing more about the hotel
    expect(screen.getByText("Anywhere else on this trip?")).toBeInTheDocument();
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    generate();
    expect(onComplete.mock.calls[0][0].cities[0]).toMatchObject({
      homebaseType: "hotel",
      hotel: { name: "Park Hyatt Tokyo", address: "3-7-1-2 Nishi-Shinjuku, Tokyo", coords: [35.685, 139.691] },
      hotelAddressStatus: "valid",
    });
  });

  test("a hotel named in the chat that isn't on the map: the address is asked for, and can be sent or skipped", async () => {
    const tokyo = (extra) => ({ cities: [{ name: "Tokyo", check_in: null, check_out: null, stay: null, hotel: null, hotel_address: null, ...extra }] });
    sendIntakeTurn
      .mockResolvedValueOnce(reply({ reply: "Nice choice! I couldn't find the address of Hotel Nowhere on the map. Do you want to send me the address?", updates: tokyo({ hotel: "Hotel Nowhere" }) }))
      .mockResolvedValueOnce(reply({ reply: "No worries!", updates: tokyo({ hotel_address: "skip" }) }));
    const onComplete = setup();
    startTrip(/in a hurry/);
    type("We're at Hotel Nowhere");
    expect(await screen.findByText(/Do you want to send me the address\?/)).toBeInTheDocument();
    // The hotel card waits, with the name filled in
    expect(screen.getByText("Add the address here if you have it, or tap Send to skip 👇")).toBeInTheDocument();
    expect(screen.getByLabelText("Hotel name")).toHaveValue("Hotel Nowhere");

    type("no, I don't have it");
    expect(await screen.findByText("No worries!")).toBeInTheDocument();
    expect(screen.getByText("Anywhere else on this trip?")).toBeInTheDocument();
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    generate();
    expect(onComplete.mock.calls[0][0].cities[0]).toMatchObject({ homebaseType: "hotel", hotel: { name: "Hotel Nowhere", address: "" } });
  });

  test("an address sent in the chat for the hotel fills it in", async () => {
    const tokyo = (extra) => ({ cities: [{ name: "Tokyo", check_in: null, check_out: null, stay: null, hotel: null, hotel_address: null, ...extra }] });
    sendIntakeTurn
      .mockResolvedValueOnce(reply({ reply: "Do you want to send me the address?", updates: tokyo({ hotel: "Hotel Nowhere" }) }))
      .mockResolvedValueOnce(reply({ reply: "Got it!", updates: tokyo({ hotel_address: "1-2-3 Shinjuku, Tokyo", hotel_coords: [35.69, 139.7] }) }));
    const onComplete = setup();
    startTrip(/in a hurry/);
    type("We're at Hotel Nowhere");
    expect(await screen.findByText("Do you want to send me the address?")).toBeInTheDocument();
    type("1-2-3 Shinjuku, Tokyo");
    expect(await screen.findByText("Got it!")).toBeInTheDocument();
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    generate();
    expect(onComplete.mock.calls[0][0].cities[0]).toMatchObject({
      hotel: { name: "Hotel Nowhere", address: "1-2-3 Shinjuku, Tokyo", coords: [35.69, 139.7] },
      hotelAddressStatus: "valid",
    });
  });

  test("hotel ideas show as cards with links, and choosing one sets the stay", async () => {
    const idea = (name, extra = {}) => ({
      name,
      city: "Tokyo",
      address: "",
      coords: null,
      website: null,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`,
      infoUrl: `https://www.google.com/search?q=${encodeURIComponent(name)}`,
      ...extra,
    });
    sendIntakeTurn.mockResolvedValueOnce(reply({
      reply: "Two central picks:",
      hotelIdeas: [
        idea("Park Hyatt Tokyo", { address: "3-7-1-2 Nishi-Shinjuku, Tokyo", coords: [35.685, 139.691], website: "https://www.hyatt.com/park-hyatt-tokyo" }),
        idea("Hotel Gracery Shinjuku"),
      ],
    }));
    const onComplete = setup();
    startTrip(/in a hurry/);
    type("Any hotel ideas near the sights?");
    expect(await screen.findByText("Two central picks:")).toBeInTheDocument();

    const cards = screen.getByRole("group", { name: "Hotel ideas" });
    expect(within(cards).getByText("3-7-1-2 Nishi-Shinjuku, Tokyo")).toBeInTheDocument();
    expect(within(cards).getByRole("link", { name: "Website" })).toHaveAttribute("href", "https://www.hyatt.com/park-hyatt-tokyo");
    expect(within(cards).getAllByRole("link", { name: "Google Maps" })).toHaveLength(2);
    // No website on the map: a search instead
    expect(within(cards).getByRole("link", { name: "More info" })).toHaveAttribute("href", "https://www.google.com/search?q=Hotel%20Gracery%20Shinjuku");

    tap("Choose Park Hyatt Tokyo");
    expect(screen.getByText("Let's go with Park Hyatt Tokyo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose Park Hyatt Tokyo" })).toHaveTextContent("Chosen");
    expect(screen.getByText("Anywhere else on this trip?")).toBeInTheDocument();
    tap("No, that's all");
    tap("Not yet");
    pickStyle("Flexible", "Balanced");
    generate();
    expect(onComplete.mock.calls[0][0].cities[0]).toMatchObject({
      homebaseType: "hotel",
      hotel: { name: "Park Hyatt Tokyo", address: "3-7-1-2 Nishi-Shinjuku, Tokyo", coords: [35.685, 139.691] },
      hotelAddressStatus: "valid",
    });
  });

  test("picking a country or city gets a short comment before the next question", async () => {
    commentOnPick.mockReset()
      .mockResolvedValueOnce({ comment: "Oh, Japan! Go to Fushimi Inari at sunrise, before the crowds ⛩️" })
      .mockResolvedValueOnce({ comment: null });
    setup(null, { pickComments: true });
    tap(/in a hurry/);
    tap("Pick Japan");
    tap("Send");
    expect(screen.getByLabelText("TriptAi is typing")).toBeInTheDocument();
    expect(await screen.findByText("Oh, Japan! Go to Fushimi Inari at sunrise, before the crowds ⛩️")).toBeInTheDocument();
    expect(commentOnPick).toHaveBeenCalledWith({ kind: "country", pick: "Japan", country: "Japan" });
    expect(screen.getByText("Where in Japan are you starting?")).toBeInTheDocument();

    // No comment: straight on
    fireEvent.change(screen.getByLabelText("City name"), { target: { value: "Tokyo" } });
    tap("Send");
    expect(await screen.findByText("When are you in Tokyo? 📅")).toBeInTheDocument();
    expect(commentOnPick).toHaveBeenLastCalledWith({ kind: "city", pick: "Tokyo", country: "Japan", after: null });
  });

  test("a message from the review goes along with the trip", async () => {
    sendIntakeTurn.mockResolvedValue(reply({ reply: "Sure, early birds it is.", updates: { travel_style: "early_bird" } }));
    const onComplete = setup(oldDraft());
    type("Actually we're early birds");
    expect(await screen.findByText("Sure, early birds it is.")).toBeInTheDocument();
    generate();
    expect(onComplete.mock.calls[0][0].travelStyle).toBe("early_bird");
  });
});
