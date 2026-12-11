// @vitest-environment jsdom
// Tester feedback (issue #138)
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

const insert = vi.fn();
vi.mock("../utils/supabase", () => ({ supabase: { from: () => ({ insert: (row) => insert(row) }) } }));
const { default: FeedbackDialog } = await import("./FeedbackDialog");

describe("FeedbackDialog", () => {
  beforeEach(() => {
    insert.mockReset();
    window.history.replaceState(null, "", "/trip/abc");
  });

  it("sends the kind, message and page, then thanks the tester", async () => {
    insert.mockResolvedValue({ error: null });
    render(<FeedbackDialog open onClose={() => {}} />);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByLabelText("An idea"));
    fireEvent.change(screen.getByLabelText(/tell us more/i), { target: { value: "  Dark mode please  " } });
    fireEvent.click(send);
    expect(await screen.findByText(/thanks! we got it/i)).toBeInTheDocument();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ kind: "idea", message: "Dark mode please", page: "/trip/abc" }));
  });

  it("keeps what they wrote when sending fails", async () => {
    insert.mockResolvedValue({ error: { message: "permission denied" } });
    render(<FeedbackDialog open onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText(/what happened/i), { target: { value: "Map is blank" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/couldn't send your feedback/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/what happened/i)).toHaveValue("Map is blank");
  });
});
