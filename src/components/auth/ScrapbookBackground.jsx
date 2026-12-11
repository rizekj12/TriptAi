import React from "react";

// Background behind the sign-in screens: a pale aqua sky with two big near-white clouds off the
// top corners, two
// palm trees in the bottom-left corner and a slate hill along the bottom. Decorative only.

const SKY = "#cdeae8";
const CLOUD = "#e8f6f5";
const HILL = "#4a605e";
const SLATE = "#4a605e";
const PALM = "#667d79";

// Paints one of our transparent PNGs in a flat color (the element's background)
const maskOf = (src) => ({
  WebkitMaskImage: `url(${src})`,
  maskImage: `url(${src})`,
  WebkitMaskSize: "contain",
  maskSize: "contain",
  WebkitMaskRepeat: "no-repeat",
  maskRepeat: "no-repeat",
});

// Palm tree silhouette (public/illustrations/palm-tree.png, painted slate). The whole tree sways a
// touch from the base of its trunk (see .palm-sway in index.css); `delay` keeps two trees from
// moving in step.
function PalmTree({ className = "", flip = false, delay = 0, color = SLATE }) {
  return (
    <div className={`absolute ${className}`} style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <div
        className="palm-sway h-full w-full"
        style={{ ...maskOf("/illustrations/palm-tree.png"), backgroundColor: color, animationDelay: `${delay}s` }}
      />
    </div>
  );
}

export default function ScrapbookBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ backgroundColor: SKY }}>
      {/* Clouds hanging off the top-left and top-right corners */}
      <div className="cloud-drift absolute -left-[10%] -top-[4%] aspect-[1200/756] w-[52vw] sm:w-[40vw]" style={{ ...maskOf("/illustrations/cloud.png"), backgroundColor: CLOUD }} />
      <div className="cloud-drift cloud-drift-alt absolute -top-[12%] right-0 aspect-[1200/756] w-[60vw] translate-x-[56%] sm:w-[50vw]" style={{ ...maskOf("/illustrations/cloud.png"), backgroundColor: CLOUD }} />
      {/* The sun and plane now live with the headline and form card (AuthLayout) */}

      {/* Two palm trees in the bottom-left corner, trunks running down behind the hill */}
      {/* On wide screens they grow and stand behind the headline */}
      <PalmTree className="bottom-0 left-[1%] aspect-[800/1120] h-[min(46vh,44vw)] lg:left-[4%] lg:h-[min(72vh,52vw)]" color={PALM} />
      <PalmTree className="bottom-[3%] left-[min(17vw,26vh)] aspect-[800/1120] h-[min(28vh,27vw)] lg:bottom-[4%] lg:left-[24vw] lg:h-[min(40vh,28vw)]" color={PALM} delay={-2.3} />

      {/* Slate hill along the bottom, rising toward the right */}
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[15%] w-full">
        <path d="M0 100 C160 45 460 30 700 26 C850 22 950 12 1000 0 V100 Z" fill={HILL} />
      </svg>
    </div>
  );
}
