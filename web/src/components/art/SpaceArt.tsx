const FORMS = {
  ship: 'M59 12h10v9h7v15h9v12h17v9h13v16H78v-7H50v7H13V57h13v-9h17V36h9V21h7z M59 32v15h10V32z M55 75h6v12h-6z M67 75h6v12h-6z',
  boss: 'M9 23h12v8h11v9h15V26h13v-9h8v9h13v14h15v-9h11v-8h12v32h-9v16H76v12H52V71H18V55H9z M28 50v9h17v-9z M83 50v9h17v-9z M55 51v12h18V51z',
  beacon: 'M59 12h10v10H59z M51 28h26v37H51z M39 36h8v20h-8z M81 36h8v20h-8z M31 39h5v14h-5z M92 39h5v14h-5z M56 70h16v10h12v7H44v-7h12z M57 34v11h14V34z',
  compass: 'M48 18h32v7h15v15h7v25h-7v15H80v7H48v-7H33V65h-7V40h7V25h15z M50 26v7H41v10h-7v19h7v10h9v7h28v-7h9V62h7V43h-7V33h-9v-7z M70 39h10v10h-7v12H61v7H49V56h7V45h14z',
  shard: 'M60 12h13v9h9v13h9v27h-9v13H72v10H54V73H43V61H33V46h9V33h9V23h9z M62 22v22H51v17h9V48h11V29h-5v-7z M73 54v14h-8v7h9V65h8V54z',
  key: 'M26 25h35v8h8v24h34v7h-9v13H82V65H65v10H26v-9h-8V34h8z M33 39v21h21V39z',
  rune: 'M58 10h12v12h12v12h12v12h13v12H94v12H82v12H70v12H58V82H46V70H34V58H21V46h13V34h12V22h12z M58 34v12H46v12h12v12h12V58h12V46H70V34z',
} as const;

export type SpaceArtType = keyof typeof FORMS;

const STAR_FIELD = Array.from({ length: 32 }, (_, i) => {
  const roll = (n: number) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  return {
    x: Math.floor(roll(i) * 126),
    y: Math.floor(roll(i + 99) * 98),
    size: i % 5 ? 1 : 2,
  };
});

export function SpaceArt({
  type,
  className = '',
}: {
  type: SpaceArtType;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 128 100"
      className={className}
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      <g fill="currentColor" opacity="0.55">
        {STAR_FIELD.map((dot, i) => (
          <rect key={i} x={dot.x} y={dot.y} width={dot.size} height={dot.size} />
        ))}
      </g>
      <path fill="currentColor" fillRule="evenodd" d={FORMS[type]} />
    </svg>
  );
}
