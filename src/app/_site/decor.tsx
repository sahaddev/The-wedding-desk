import type { ThemeId } from "@/themes/themes";

/** The small pattern of the Modern theme, after an Indian jaali screen. */
export function Jaali({ className }: { className: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      className={`text-gold shrink-0 ${className}`}
    >
      <rect x="3" y="3" width="34" height="34" />
      <path d="M20 5.9 34.1 20 20 34.1 5.9 20z" />
      <rect x="14" y="14" width="12" height="12" />
      <circle cx="20" cy="20" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** What a theme draws behind the page. */
export function Backdrop({ theme }: { theme: ThemeId }) {
  if (theme === "red-gold") return <Festive />;
  if (theme === "soft-floral") return <Corners />;
  return null;
}

/** A garland along the top, and faint mandalas and paisleys, for Red and Gold. */
function Festive() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-1 overflow-hidden"
    >
      <Mandala className="text-gold absolute -top-16 -right-28 size-72 opacity-20 @2xl:-top-24 @2xl:right-auto @2xl:-left-24 @2xl:size-96" />
      <Paisley className="text-gold absolute top-1/2 -left-10 hidden size-56 opacity-20 @2xl:block" />
      <Paisley className="text-names absolute -right-20 -bottom-20 size-72 opacity-10 @2xl:size-105" />
      <Garland />
    </div>
  );
}

const SWAGS = [0, 200, 400, 600, 800, 1000];
const LEAVES = [
  [40, 16],
  [75, 21],
  [125, 21],
  [160, 16],
];

const Garland = () => (
  <svg
    viewBox="0 0 1200 84"
    preserveAspectRatio="xMidYMin slice"
    className="absolute inset-x-0 top-0 h-16 w-full @2xl:h-20"
  >
    {SWAGS.map((x) => (
      <g key={x} transform={`translate(${x})`}>
        <path
          d="M0 6q100 26 200 0"
          fill="none"
          strokeWidth="1.5"
          className="stroke-gold"
        />
        {LEAVES.map(([left, top]) => (
          <path
            key={left}
            d={`M${left} ${top}c-6 12-4 26 2 32 6-6 8-20-2-32Z`}
            className="fill-mint"
          />
        ))}
        <circle cx="100" cy="24" r="10" className="fill-marigold" />
        <circle cx="100" cy="24" r="6" className="fill-gold" />
        <circle cx="100" cy="24" r="2.2" className="fill-main" />
        <path d="M200 6v28" className="stroke-gold" />
        <circle cx="200" cy="34" r="8" className="fill-gold" />
        <circle cx="200" cy="34" r="5" className="fill-marigold" />
        <circle cx="200" cy="48" r="3" className="fill-main" />
      </g>
    ))}
  </svg>
);

const EIGHTHS = [0, 45, 90, 135, 180, 225, 270, 315];

const Mandala = ({ className }: { className: string }) => (
  <svg
    viewBox="0 0 200 200"
    fill="none"
    stroke="currentColor"
    strokeWidth="0.8"
    className={className}
  >
    <circle cx="100" cy="100" r="90" strokeDasharray="4 4" />
    <circle cx="100" cy="100" r="72" />
    <circle cx="100" cy="100" r="52" strokeDasharray="2 3" />
    <circle cx="100" cy="100" r="30" />
    {EIGHTHS.map((angle) => (
      <path
        key={angle}
        d="M100 10c12 25 12 55 0 80-12-25-12-55 0-80Z"
        transform={`rotate(${angle} 100 100)`}
      />
    ))}
  </svg>
);

const Paisley = ({ className }: { className: string }) => (
  <svg
    viewBox="0 0 120 120"
    fill="none"
    stroke="currentColor"
    strokeWidth="0.9"
    className={className}
  >
    <path d="M60 15c24 0 36 23 28 45S56 90 50 108C44 90 24 82 18 60S36 15 60 15Z" />
    <path
      d="M58 28c14 0 22 14 17 28S55 76 52 88C49 76 35 70 31 56S44 28 58 28Z"
      strokeDasharray="2 2"
    />
    <circle cx="55" cy="52" r="5" />
  </svg>
);

/** Watercolour roses and jasmine in the corners of the Soft Floral theme. */
function Corners() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-1 overflow-hidden"
    >
      <Cluster className="-top-6 -left-6" />
      <Cluster className="-top-6 -right-6 -scale-x-100" />
      <Cluster className="-bottom-6 -left-6 -scale-y-100" />
      <Cluster className="-right-6 -bottom-6 -scale-100" />
    </div>
  );
}

const PETALS = [0, 72, 144, 216, 288];

function Cluster({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 300 300"
      className={`absolute size-40 opacity-65 @2xl:size-72 ${className}`}
    >
      <g className="fill-mint" fillOpacity="0.27">
        <path d="M20 140c35-30 75-25 95 5-35 10-70 15-95-5Z" />
        <path d="M120 25c25 30 20 70-10 90-10-35-15-65 10-90Z" />
        <path d="M50 185c35-20 70-10 80 20-35 5-65 0-80-20Z" />
      </g>
      <g className="fill-names">
        {/* Rings that fade out, instead of a gradient, which would need its own id. */}
        <circle cx="70" cy="70" r="58" fillOpacity="0.1" />
        <circle cx="70" cy="70" r="48" fillOpacity="0.12" />
        <circle cx="70" cy="70" r="37" fillOpacity="0.14" />
        <path
          d="M70 40c18 0 28 15 22 32-6 16-30 20-42 6s0-38 20-38Z"
          fillOpacity="0.25"
        />
        <path d="M68 50c12 0 18 10 12 20s-20 10-24-2 4-18 12-18Z" fillOpacity="0.32" />
      </g>
      {["translate(130 85)", "translate(45 145) scale(0.8)"].map((place) => (
        <g key={place} transform={place}>
          {PETALS.map((angle) => (
            <ellipse
              key={angle}
              cy="-14"
              rx="6"
              ry="13"
              transform={`rotate(${angle})`}
              className="fill-card"
              fillOpacity="0.85"
            />
          ))}
          <circle r="3.5" className="fill-gold" />
        </g>
      ))}
    </svg>
  );
}
