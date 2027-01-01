// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import FadeScroll from "./FadeScroll";

describe("FadeScroll", () => {
  it("shows the fade only while there's more below", () => {
    render(<FadeScroll><button>Send</button></FadeScroll>);
    const fade = screen.getByTestId("scroll-fade");
    const scroller = fade.previousElementSibling;
    expect(fade).toHaveClass("opacity-0");

    Object.defineProperties(scroller, { scrollHeight: { value: 500 }, clientHeight: { value: 200 } });
    fireEvent.scroll(scroller, { target: { scrollTop: 100 } });
    expect(fade).toHaveClass("opacity-100");

    fireEvent.scroll(scroller, { target: { scrollTop: 300 } });
    expect(fade).toHaveClass("opacity-0");
  });

  it("fades out above a pinned row, and keeps fields clear of it", () => {
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, value: 48 });
    render(<FadeScroll><div data-pinned><button>Send</button></div></FadeScroll>);
    delete HTMLElement.prototype.offsetHeight;
    const fade = screen.getByTestId("scroll-fade");
    expect(fade).toHaveStyle({ bottom: "48px" });
    expect(fade.previousElementSibling.style.scrollPaddingBottom).toBe("48px");
  });
});
