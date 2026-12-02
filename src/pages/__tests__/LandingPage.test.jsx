// @vitest-environment jsdom
import React from "react";
import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LandingPage from "../LandingPage";

describe("LandingPage", () => {
  test("shows the chat and itinerary previews and links to sign-up and sign-in", () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByRole("img", { name: /planning chat/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /itinerary/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /plan my trip/i })).toHaveAttribute("href", "/signup");
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/signin");
  });
});
