// @vitest-environment jsdom
// Invite-only sign-up (issue #136): the database refuses emails that aren't on the beta list,
// and the sign-in screen explains that instead of showing Supabase's raw error.
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const signUp = vi.fn();
vi.mock("../../utils/supabase", () => ({
  supabase: { auth: { signUp: (...args) => signUp(...args), signInWithPassword: vi.fn(), signInWithOAuth: vi.fn() } },
}));
const { default: AuthScreen } = await import("./AuthScreen");

describe("AuthScreen during the private beta", () => {
  beforeEach(() => {
    signUp.mockReset();
    window.history.replaceState(null, "", "/");
  });

  it("explains the invite list when sign-up is refused", async () => {
    signUp.mockResolvedValue({ data: {}, error: { message: "Database error saving new user" } });
    render(<AuthScreen />, { wrapper: MemoryRouter });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: "Sam" } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByPlaceholderText(/at least/i), { target: { value: "longenough" } });
    fireEvent.submit(screen.getByPlaceholderText(/at least/i).closest("form"));
    expect(await screen.findByText(/private beta/i)).toBeInTheDocument();
    expect(screen.queryByText(/database error/i)).toBeNull();
  });

  it("explains it after a refused Google sign-up too", () => {
    window.history.replaceState(null, "", "/?error=server_error&error_description=Database+error+saving+new+user");
    render(<AuthScreen />, { wrapper: MemoryRouter });
    expect(screen.getByText(/private beta/i)).toBeInTheDocument();
  });
});
