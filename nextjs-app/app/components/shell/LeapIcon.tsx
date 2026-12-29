/** A hop from one dot to another. */
export function LeapIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M2 7C2.6 1.6 9.4 1.6 10 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="2" cy="9.4" r="1.5" fill="currentColor" />
      <circle cx="10" cy="9.4" r="1.5" fill="currentColor" />
    </svg>
  );
}
