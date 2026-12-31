// @vitest-environment jsdom
// "Delete my account" (issue #137): only after typing DELETE, then the session is dropped
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import pkg from "../../../package.json";

const deleteMyAccount = vi.fn();
const signOut = vi.fn();
vi.mock("../../utils/profile", () => ({ deleteMyAccount: (...args) => deleteMyAccount(...args) }));
vi.mock("../../utils/supabase", () => ({ supabase: { auth: { signOut: (...args) => signOut(...args) } } }));
const { default: AccountSection } = await import("./AccountSection");

const renderSection = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AccountSection />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("AccountSection", () => {
  beforeEach(() => {
    deleteMyAccount.mockReset();
    signOut.mockReset();
  });

  it("shows the app version from package.json (issue #88)", () => {
    renderSection();
    expect(screen.getByText(`TriptAi v${pkg.version}`)).toBeInTheDocument();
  });

  it("links to the privacy page", () => {
    renderSection();
    expect(screen.getByRole("link", { name: /privacy page/i })).toHaveAttribute("href", "/privacy");
  });

  it("deletes only once DELETE is typed, then signs out", async () => {
    deleteMyAccount.mockResolvedValue({ ok: true });
    renderSection();
    fireEvent.click(screen.getByRole("button", { name: /delete my account/i }));
    const button = screen.getByRole("button", { name: /delete everything/i });
    fireEvent.change(screen.getByLabelText(/type delete/i), { target: { value: "delete" } });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/type delete/i), { target: { value: "DELETE" } });
    fireEvent.click(button);
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));
    expect(deleteMyAccount).toHaveBeenCalledWith("DELETE");
  });

  it("shows the error and keeps the session if deleting fails", async () => {
    deleteMyAccount.mockRejectedValue(new Error("Couldn't delete your account. Please try again, or contact us."));
    renderSection();
    fireEvent.click(screen.getByRole("button", { name: /delete my account/i }));
    fireEvent.change(screen.getByLabelText(/type delete/i), { target: { value: "DELETE" } });
    fireEvent.click(screen.getByRole("button", { name: /delete everything/i }));
    expect(await screen.findByText(/couldn't delete your account/i)).toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });
});
