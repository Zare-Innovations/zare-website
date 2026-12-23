/**
 * Santa hat for the header logo. Decorative, and hidden by globals.css unless
 * <html> carries data-season="christmas". It lives beside the logo rather
 * than inside `ZareLogo` because the portal and the Scale Challenge share
 * that artwork. The parent must be positioned.
 */
export function SantaHat() {
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" className="santa-hat">
      {/* Cone, its tip folding over to the right */}
      <path
        fill="var(--color-festive-red)"
        d="M9 36C11 19 21 5 35 4c10-.6 18 7 21 19l-6 2c-3-5-6-7-9-7 4 5 6 11 7 18Z"
      />
      {/* The fold's shaded underside */}
      <path
        fill="var(--color-festive-red-deep)"
        d="M41 18c-3-3-7-4.5-11-4 6 4 10 12 11 22h7c-1-7-3-13-7-18Z"
      />
      {/* Fur band and pompom */}
      <rect x="4" y="33" width="49" height="12" rx="6" fill="var(--color-festive-snow)" />
      <circle cx="54" cy="26" r="6.5" fill="var(--color-festive-snow)" />
    </svg>
  );
}
