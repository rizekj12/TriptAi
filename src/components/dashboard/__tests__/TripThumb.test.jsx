// @vitest-environment jsdom
// City photos on trip cards (issue #121)
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";

vi.mock("../../../utils/api", () => ({ apiJson: vi.fn() }));
const { apiJson } = await import("../../../utils/api");
const { resetCityImages } = await import("../../../utils/cityImages");
const { default: TripThumb } = await import("../TripThumb");

const KYOTO = { hero: "https://cdn/kyoto/hero.jpg", thumb: "https://cdn/kyoto/thumb.jpg", photographer: "Ana Lens", sourceUrl: "https://unsplash/1" };

beforeEach(() => {
  resetCityImages();
  apiJson.mockReset();
});

describe("TripThumb", () => {
  it("shows the photo of the trip's first city", async () => {
    apiJson.mockResolvedValue({ images: { "kyoto|japan": KYOTO } });
    render(<TripThumb country="Japan" cities={["Kyoto", "Tokyo"]} />);
    const img = await screen.findByRole("img", { name: "Kyoto" });
    expect(img).toHaveAttribute("src", KYOTO.thumb);
    expect(img).toHaveAttribute("title", "Photo by Ana Lens on Unsplash");
    expect(apiJson).toHaveBeenCalledWith("POST", "/api/city-images", { places: [{ city: "Kyoto", country: "Japan" }] }, { auth: true });
  });

  it("asks once for cards shown together, and once per city", async () => {
    apiJson.mockResolvedValue({ images: { "kyoto|japan": KYOTO, "lisbon|portugal": null } });
    render(
      <>
        <TripThumb country="Japan" cities={["Kyoto"]} />
        <TripThumb country="Japan" cities={["Kyoto"]} size="hero" />
        <TripThumb country="Portugal" cities={["Lisbon"]} />
      </>
    );
    await screen.findAllByRole("img", { name: "Kyoto" });
    expect(apiJson).toHaveBeenCalledTimes(1);
    expect(apiJson.mock.calls[0][2].places).toHaveLength(2);
    expect(screen.getAllByRole("img", { name: "Kyoto" }).map((i) => i.getAttribute("src"))).toEqual([KYOTO.thumb, KYOTO.hero]);
  });

  it("falls back to the country photo when the city has none", async () => {
    apiJson.mockResolvedValue({ images: { "lisbon|portugal": null } });
    render(<TripThumb country="Portugal" cities={["Lisbon"]} />);
    expect(await screen.findByRole("img", { name: "Lisbon" })).toHaveAttribute("src", "/destinations/portugal.jpg");
  });

  it("falls back to the country photo if the city photo stops loading", async () => {
    apiJson.mockResolvedValue({ images: { "osaka|japan": { ...KYOTO, thumb: "https://cdn/gone.jpg" } } });
    render(<TripThumb country="Japan" cities={["Osaka"]} />);
    const img = await screen.findByRole("img", { name: "Osaka" });
    expect(img).toHaveAttribute("src", "https://cdn/gone.jpg");
    fireEvent.error(img);
    expect(screen.getByRole("img", { name: "Osaka" })).toHaveAttribute("src", "/destinations/japan.jpg");
    expect(screen.getByRole("img", { name: "Osaka" })).not.toHaveAttribute("title");
  });

  it("falls back when the server can't be reached", async () => {
    apiJson.mockRejectedValue(new Error("offline"));
    render(<TripThumb country="Spain" cities={["Seville"]} />);
    expect(await screen.findByRole("img", { name: "Seville" })).toHaveAttribute("src", "/destinations/spain.jpg");
  });

  it("shows a plain tile, with no flag, when there's no photo at all", async () => {
    apiJson.mockResolvedValue({ images: { "lima|peru": null } });
    const { container } = render(<TripThumb country="Peru" cities={["Lima"]} />);
    await waitFor(() => expect(container.querySelector(".animate-pulse")).toBeNull());
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.textContent).not.toMatch(/🇵🇪/u);
  });

  it("uses a hand-picked city photo without asking the server", () => {
    render(<TripThumb country="United States" cities={["Chattanooga, TN"]} />);
    expect(screen.getByRole("img")).toHaveAttribute("src", "/destinations/chattanooga.jpg");
    expect(apiJson).not.toHaveBeenCalled();
  });

  it("uses the bundled photo for a country with no city", () => {
    render(<TripThumb country="Greece" />);
    expect(screen.getByRole("img", { name: "Greece" })).toHaveAttribute("src", "/destinations/greece.jpg");
    expect(apiJson).not.toHaveBeenCalled();
  });
});
