import { Link } from 'react-router-dom';
import { BOSS_QUEST_ID, PUZZLE_QUEST_ID } from '../config.ts';
import type { ItemView } from '../stellar/registry.ts';
import { Icon } from './art/Icon.tsx';

interface GalaxyMapProps {
  owned: ItemView[] | null;
}

interface Planet {
  tag: string;
  name: string;
  description: string;
  planetClass: string;
  ring?: boolean;
  position: string;
  delay: string;
  status: string;
}

/** Galaxy map. Worlds are shown for information; travel happens in Explore Galaxy. */
export function GalaxyMap({ owned }: GalaxyMapProps) {
  const bossCount = owned?.filter((item) => item.questId === BOSS_QUEST_ID).length ?? 0;
  const puzzleCount = owned?.filter((item) => item.questId === PUZZLE_QUEST_ID).length ?? 0;

  const planets: Planet[] = [
    {
      tag: 'Boss Fight',
      name: 'The Realm Warden',
      description: 'Read the intent. Attack or block. Claim the item.',
      planetClass: 'planet-boss',
      ring: true,
      position: 'sm:left-[4%] sm:top-[5%]',
      delay: '0s',
      status: owned === null ? 'Open world' : bossCount > 0 ? `${bossCount} item${bossCount === 1 ? '' : 's'} claimed` : 'No item yet',
    },
    {
      tag: 'Puzzle World',
      name: 'Rune Sum',
      description: 'Pick runes that add up to the target.',
      planetClass: 'planet-puzzle',
      position: 'sm:right-[5%] sm:top-[5%]',
      delay: '1.2s',
      status: owned === null ? 'Open world' : puzzleCount > 0 ? `${puzzleCount} item${puzzleCount === 1 ? '' : 's'} claimed` : 'No item yet',
    },
    {
      tag: 'New World',
      name: 'Aurora-9',
      description: 'Under preparation. Will be available soon.',
      planetClass: 'planet-aurora',
      position: 'sm:top-[4%] sm:left-1/2 sm:-translate-x-1/2',
      delay: '1.6s',
      status: 'Under preparation',
    },
    {
      tag: 'New World',
      name: 'Vespera',
      description: 'Under preparation. Will be available soon.',
      planetClass: 'planet-vespera',
      ring: true,
      position: 'sm:bottom-[4%] sm:left-1/2 sm:-translate-x-1/2',
      delay: '2.4s',
      status: 'Under preparation',
    },
    {
      tag: 'Collection',
      name: 'Vault of Relics',
      description: 'See the items you earned and bought.',
      planetClass: 'planet-vault',
      ring: true,
      position: 'sm:bottom-[3%] sm:left-[7%]',
      delay: '2.1s',
      status: owned === null ? 'View vault' : `${owned.length} item${owned.length === 1 ? '' : 's'}`,
    },
    {
      tag: 'Marketplace',
      name: 'Trade Station',
      description: 'List, buy and transfer items for XLM.',
      planetClass: 'planet-market',
      position: 'sm:right-[7%] sm:bottom-[3%]',
      delay: '0.6s',
      status: 'XLM market',
    },
  ];

  return (
    <section className="hud-panel overflow-hidden p-3 sm:p-4" aria-label="Galaxy map">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 px-1">
        <div>
          <p className="label mb-1">02 / Sector map // 06 signals</p>
          <h1 className="font-pixel text-[clamp(1.7rem,4vw,2.6rem)] leading-[0.92] font-bold tracking-[-0.03em] uppercase">
            Stellar Realms Command Hub
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/explore"
            className="btn-secondary min-h-9 gap-1.5 px-3 py-1.5 text-xs"
          >
            <Icon name="explorer" size={15} />
            Explore galaxy
          </Link>
        </div>
      </div>

      <div className="relative overflow-hidden border-2 border-ink bg-night p-3 text-paper sm:h-[580px] sm:p-0">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="star-layer star-layer-far animate-twinkle" />
          <div className="star-layer star-layer-near animate-twinkle-slow" />
        </div>

        {/* Central star and orbit rings (desktop). */}
        <div aria-hidden className="pointer-events-none hidden sm:block">
          <div className="animate-orbit absolute top-1/2 left-1/2 h-[290px] w-[290px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-paper/25">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-paper" />
          </div>
          <div className="absolute top-1/2 left-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper/10" />
          <div className="star-core absolute top-1/2 left-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-14 text-center">
            <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-paper/70">Core</p>
          </div>
        </div>

        <div className="relative grid grid-cols-2 gap-3 sm:block sm:h-full">
          {planets.map((planet) => (
            <div
              key={planet.name}
              className={`flex flex-col items-center gap-2 border-2 border-paper/40 bg-night p-3 text-center text-paper sm:absolute sm:w-44 sm:border-0 sm:bg-transparent sm:p-0 ${planet.position}`}
            >
              <div
                className="animate-floaty relative flex h-16 w-16 items-center justify-center sm:h-24 sm:w-24"
                style={{ animationDelay: planet.delay }}
              >
                <span className={`planet-orb h-full w-full ${planet.planetClass}`}>
                  {planet.ring && <span className="planet-ring" />}
                </span>
              </div>
              <span className="border border-paper/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em]">
                {planet.tag}
              </span>
              <span className="font-pixel text-lg leading-none font-bold uppercase sm:text-xl">
                {planet.name}
              </span>
              <span className="hidden text-xs leading-snug text-haze sm:block">
                {planet.description}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-haze">
                {planet.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
