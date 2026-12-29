import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/art/Icon.tsx';
import { sfx } from '../game/sfx.ts';

/**
 * First screen when the game opens: the tunnel art fills the screen and the
 * Play button sits in the exact middle. Play enters the command hub. The start
 * screen is not linked from anywhere inside the game.
 */
export function StartPage() {
  const navigate = useNavigate();

  function enterGame(): void {
    sfx('click');
    navigate('/hub');
  }

  return (
    <section
      className="start-screen relative h-[100dvh] min-h-[520px] w-full overflow-hidden text-paper"
      aria-label="Stellar Realms start screen"
    >
      <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-3 px-4 text-center sm:top-12">
        <span className="flex items-center gap-2.5 border border-paper/70 bg-night/70 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em]">
          <span aria-hidden className="size-2 bg-paper" /> Deep space transmission
        </span>
        <h1 className="font-pixel text-[clamp(2.8rem,8vw,5.5rem)] leading-[0.9] font-bold tracking-[-0.035em] uppercase drop-shadow-[4px_4px_0_rgba(0,0,0,0.85)]">
          Stellar Realms
          <span className="text-ash">.</span>
        </h1>
        <p className="max-w-md text-xs font-bold uppercase tracking-[0.2em] text-haze sm:text-sm">
          Win the fight. Prove it on chain. Own the relic.
        </p>
      </div>

      <button
        type="button"
        onClick={enterGame}
        className="start-play absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        Play <Icon name="arrow" size={22} />
      </button>

      <p className="absolute inset-x-0 bottom-4 px-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-haze">
        Black-and-white space RPG · Stellar testnet
      </p>
    </section>
  );
}
