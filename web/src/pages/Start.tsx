import { useNavigate } from 'react-router-dom';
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
      className="start-screen relative h-[100dvh] min-h-[520px] w-full overflow-hidden text-white"
      aria-label="Stellar Realms start screen"
    >
      <div className="pointer-events-none absolute inset-x-0 top-6 flex flex-col items-center gap-3 px-4 text-center sm:top-12">
        <h1 className="text-xl uppercase text-white drop-shadow-[3px_3px_0_rgba(0,0,0,0.9)] sm:text-3xl">
          Stellar Realms
        </h1>
        <p className="max-w-md text-xs uppercase tracking-[0.2em] text-slate-200 sm:text-sm">
          Win the fight. Prove it on chain. Own the relic.
        </p>
      </div>

      <button
        type="button"
        onClick={enterGame}
        className="start-play absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <span aria-hidden>▶</span> Play
      </button>

      <p className="absolute inset-x-0 bottom-4 px-4 text-center text-[10px] uppercase tracking-[0.2em] text-slate-300">
        Black-and-white space RPG · Stellar testnet
      </p>
    </section>
  );
}
