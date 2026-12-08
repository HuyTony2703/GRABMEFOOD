const dimensions = { sm: 48, md: 68, lg: 96 };

export function BrandLogo({ size = "md", showWordmark = false }: {
  size?: keyof typeof dimensions;
  showWordmark?: boolean;
}) {
  return <span className={`brand-logo brand-logo--${size}`} aria-hidden="true">
    <svg width={dimensions[size]} viewBox="0 0 96 64" focusable="false">
      <path d="M5 10v15a6 6 0 0 0 12 0V10M11 10v44"
        fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <circle cx="48" cy="32" r="28" fill="currentColor" />
      <circle cx="48" cy="32" r="23" fill="none" stroke="#fff" strokeWidth="1.4" />
      <text x="48" y="44" fill="#fff" textAnchor="middle" fontSize="36" fontWeight="700"
        fontFamily="Spectral, Georgia, serif">G</text>
      <path d="M91 8c-7 5-11 13-11 23v5h7v18a2 2 0 0 0 4 0Z" fill="currentColor" />
    </svg>
    {showWordmark && <span className="brand-logo__wordmark">GRABMEFOOD</span>}
  </span>;
}
