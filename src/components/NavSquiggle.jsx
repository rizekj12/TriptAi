export default function NavSquiggle() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 6"
      preserveAspectRatio="none"
      className="pointer-events-none absolute bottom-1 left-1/2 h-1 w-2/3 -translate-x-1/2 text-current opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      <path
        d="M0 3 Q5 0 10 3 T20 3 T30 3 T40 3 T50 3 T60 3 T70 3 T80 3 T90 3 T100 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
