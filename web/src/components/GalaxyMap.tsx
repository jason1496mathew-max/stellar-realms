import { Link } from 'react-router-dom';
import { BOSS_QUEST_ID, PUZZLE_QUEST_ID } from '../config.ts';
import type { ItemView } from '../stellar/registry.ts';

interface GalaxyMapProps {
  owned: ItemView[] | null;
}

interface Planet {
  to: string;
  tag: string;
  name: string;
  description: string;
  planetClass: string;
  ring?: boolean;
  position: string;
  delay: string;
  status: string;
}

/** Interactive galaxy map. Each planet opens an existing game route. */
export function GalaxyMap({ owned }: GalaxyMapProps) {
  const bossClaimed = owned?.some((item) => item.questId === BOSS_QUEST_ID) ?? false;
  const puzzleClaimed = owned?.some((item) => item.questId === PUZZLE_QUEST_ID) ?? false;

  const planets: Planet[] = [
    {
      to: '/boss',
      tag: 'Boss Fight',
      name: 'The Realm Warden',
      description: 'Read the intent. Attack or block. Claim the item.',
      planetClass: 'planet-boss',
      ring: true,
      position: 'sm:left-[4%] sm:top-[5%]',
      delay: '0s',
      status: owned === null ? 'Open world' : bossClaimed ? 'Item claimed' : 'No item yet',
    },
    {
      to: '/puzzle',
      tag: 'Puzzle World',
      name: 'Rune Sum',
      description: 'Pick runes that add up to the target.',
      planetClass: 'planet-puzzle',
      position: 'sm:right-[5%] sm:top-[5%]',
      delay: '1.2s',
      status: owned === null ? 'Open world' : puzzleClaimed ? 'Item claimed' : 'No item yet',
    },
    {
      to: '/collection',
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
      to: '/market',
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
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-cyan-300/80">
            Galaxy map
          </p>
          <h1 className="text-glow text-xl font-black uppercase tracking-tight text-white sm:text-2xl">
            Stellar Realms Command Hub
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-200 sm:flex">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-300" />
            Choose a world
          </span>
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 rounded-full border border-cyan-300/50 bg-cyan-400/20 px-3.5 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-cyan-50 shadow-[0_0_22px_rgba(34,211,238,0.28)] transition hover:bg-cyan-400/30 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            <span aria-hidden>➤</span>
            Explore galaxy
          </Link>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(30,41,90,0.55),rgba(3,7,20,0.9)_70%)] p-3 sm:h-[530px] sm:p-0">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="star-layer star-layer-far animate-twinkle" />
          <div className="star-layer star-layer-near animate-twinkle-slow" />
        </div>

        {/* Central star and orbit rings (desktop). */}
        <div aria-hidden className="pointer-events-none hidden sm:block">
          <div className="animate-orbit absolute left-1/2 top-1/2 h-[290px] w-[290px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-cyan-300/15">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.9)]" />
          </div>
          <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.06]" />
          <div className="star-core absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 translate-y-14 text-center">
            <p className="text-[9px] font-semibold uppercase tracking-[0.3em] text-amber-200/70">
              Core
            </p>
          </div>
        </div>

        <div className="relative grid grid-cols-2 gap-3 sm:block sm:h-full">
          {planets.map((planet) => (
            <Link
              key={planet.to}
              to={planet.to}
              aria-label={`${planet.tag}: ${planet.name}`}
              className={`group flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-center transition duration-300 hover:border-cyan-300/40 hover:bg-cyan-400/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 sm:absolute sm:w-40 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 sm:hover:bg-transparent ${planet.position}`}
            >
              <div
                className="animate-floaty relative flex h-16 w-16 items-center justify-center sm:h-24 sm:w-24"
                style={{ animationDelay: planet.delay }}
              >
                <span className={`planet-orb h-full w-full ${planet.planetClass}`}>
                  {planet.ring && <span className="planet-ring" />}
                </span>
              </div>
              <span className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-cyan-200">
                {planet.tag}
              </span>
              <span className="text-sm font-bold text-white transition group-hover:text-cyan-100 sm:text-base">
                {planet.name}
              </span>
              <span className="hidden text-[11px] leading-snug text-slate-400 sm:block">
                {planet.description}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-200/90">
                {planet.status}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
