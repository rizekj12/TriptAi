import React, { useCallback, useEffect, useRef, useState } from "react";

// A scrolling area that fades out at the bottom while there's more to scroll to. Goes in a
// height-limited flex column. The fade is white, to match the panel behind it. If the content
// ends in a sticky [data-pinned] row (e.g. a Send button), the fade sits just above it.
export default function FadeScroll({ children }) {
  const scroller = useRef(null);
  const content = useRef(null);
  const [more, setMore] = useState(false);
  const [pinned, setPinned] = useState(0);

  const check = useCallback(() => {
    const el = scroller.current;
    // A few pixels of slack: scroll positions can be fractional
    if (!el) return;
    setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 4);
    setPinned(el.querySelector("[data-pinned]")?.offsetHeight || 0);
  }, []);

  // The content can change without changing size
  useEffect(check, [check, children]);

  // Re-check when the area or what's in it changes size (new question, added fields, rotation)
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(check);
    observer.observe(scroller.current);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [check]);

  // Browsers may leave a focused field partly behind the pinned row; bring it fully into view
  const showField = (e) => {
    if (e.target.matches("input, textarea, select")) e.target.scrollIntoView?.({ block: "nearest" });
  };

  return (
    <div className="relative flex min-h-0 flex-col">
      <div ref={scroller} onScroll={check} onFocus={showField} style={{ scrollPaddingBottom: pinned }} className="min-h-0 overflow-y-auto">
        <div ref={content}>{children}</div>
      </div>
      <div
        aria-hidden="true"
        data-testid="scroll-fade"
        style={{ bottom: pinned }}
        className={`pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-t from-white via-white/80 to-white/0 transition-opacity duration-200 ${more ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
