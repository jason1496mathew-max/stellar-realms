const ICONS = {
  logo: 'M10 0h4v6h4v4h6v4h-6v4h-4v6h-4v-6H6v-4H0v-4h6V6h4z M10 10v4h4v-4z',
  command: 'M2 2h20v16H2z M4 4v12h16V4z M7 20h10v2H7z M6 7h2v2H6z M8 9h2v2H8z M6 11h2v2H6z M11 12h6v2h-6z',
  explorer: 'M10 0h4v3h4v2h3v4h3v6h-3v4h-3v2h-4v3h-4v-3H6v-2H3v-4H0V9h3V5h3V3h4z M8 5v2H5v4H2v2h3v4h3v2h8v-2h3v-4h3v-2h-3V7h-3V5z M14 7h3v3h-2v4h-3v3H7v-4h2v-3h5z',
  collection: 'M3 0h18v3h3v18h-3v3H3v-3H0V3h3z M4 5v14h16V5z M10 6h4v3h3v6h-3v3h-4v-3H7V9h3z M10 10v4h4v-4z',
  arrow: 'M12 4h3v3h3v3h4v4h-4v3h-3v3h-3v-5H2V9h10z',
  diagonal: 'M6 3h15v15h-3V8L5 21l-2-2L16 6H6z',
  market: 'M2 4h20v6h-2v11H4V10H2z M4 6v2h16V6z M6 12v7h5v-7z M13 12v7h5v-7z',
  cross: 'M11 0h2v7h-2z M11 17h2v7h-2z M0 11h7v2H0z M17 11h7v2h-7z M10 10h4v4h-4z',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  className = '',
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path fillRule="evenodd" d={ICONS[name]} />
    </svg>
  );
}
