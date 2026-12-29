export function TraceLensLogo({
  size = 'md',
}: {
  size?: 'sm' | 'md' | 'lg'
}) {
  const boxClass =
    size === 'lg'
      ? 'h-12 w-12'
      : size === 'sm'
        ? 'h-7 w-7'
        : 'h-9 w-9'

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${boxClass} shrink-0 drop-shadow-xs`}
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#4B5966" />
        <rect
          x="5.5"
          y="5.5"
          width="53"
          height="53"
          rx="10"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="2"
        />
        {/* Optical lens reticle */}
        <circle cx="32" cy="32" r="20" stroke="#FFFFFF" strokeWidth="2.6" />
        {/* 3 staggered waterfall trace bars (middle critical path bar in orange) */}
        <rect x="19" y="21" width="16" height="4.5" rx="2.25" fill="#FFFFFF" />
        <rect x="24" y="29.75" width="21" height="4.5" rx="2.25" fill="#F39221" />
        <rect
          x="28"
          y="38.5"
          width="13"
          height="4.5"
          rx="2.25"
          fill="#FFFFFF"
          fillOpacity="0.82"
        />
        {/* Corner telemetry beacon dot */}
        <circle cx="51" cy="13" r="4" fill="#F39221" />
      </svg>
    </span>
  )
}
