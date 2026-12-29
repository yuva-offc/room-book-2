export function RoomBookLogo({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`text-primary ${className}`} aria-hidden="true">
      <rect x="0" y="0" width="24" height="24" rx="6" fill="currentColor" />
      <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round">
        <rect x="5" y="6" width="14" height="13" rx="2" />
        <path d="M5 10h14M9 4v4M15 4v4" />
      </g>
      <g fill="#fff">
        <rect x="8" y="13" width="2.4" height="2.4" rx="0.5" />
        <rect x="13" y="13" width="2.4" height="2.4" rx="0.5" />
      </g>
    </svg>
  );
}
