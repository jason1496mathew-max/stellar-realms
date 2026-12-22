import { Link } from 'react-router-dom';
import { SetupNotice } from '../components/SetupNotice.tsx';
import { useSession } from '../stellar/session.tsx';

export function HomePage() {
  const { address, busy, startDemo, connect, error } = useSession();

  return (
    <div className="space-y-8">
      <SetupNotice />

      <section className="space-y-4 pt-6 text-center">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
          Game rewards players cannot fake.
        </h1>
        <p className="mx-auto max-w-2xl text-lg text-slate-300">
          Win the fight. The rules contract checks your moves. Only a proven win mints the item.
        </p>
      </section>

      {!address && (
        <section className="card mx-auto max-w-xl space-y-3 text-center">
          <p className="text-sm text-slate-300">
            Start in one click with a testnet demo account. No wallet, no real value.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              className="btn-primary flex-1"
              disabled={busy}
              onClick={() => void startDemo().catch(() => undefined)}
            >
              {busy ? 'Preparing the account...' : 'Play now'}
            </button>
            <button
              type="button"
              className="btn-secondary flex-1"
              disabled={busy}
              onClick={() => void connect().catch(() => undefined)}
            >
              Connect wallet
            </button>
          </div>
          {error && <p className="text-sm text-rose-300">{error}</p>}
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <Link to="/boss" className="card group space-y-2 transition hover:border-indigo-600">
          <h2 className="text-xl font-semibold">Stellar Realms boss fight</h2>
          <p className="text-sm text-slate-300">
            Read the boss intent, attack and block, then claim the item.
          </p>
          <span className="text-sm font-medium text-indigo-300 group-hover:underline">
            Enter the fight →
          </span>
        </Link>
        <Link to="/puzzle" className="card group space-y-2 transition hover:border-indigo-600">
          <h2 className="text-xl font-semibold">Rune Sum</h2>
          <p className="text-sm text-slate-300">
            A second game on the same registry. Pick runes that add up to the target.
          </p>
          <span className="text-sm font-medium text-indigo-300 group-hover:underline">
            Open the puzzle →
          </span>
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <h3 className="font-semibold">1. Play</h3>
          <p className="text-sm text-slate-300">Moves are recorded, not trusted.</p>
        </div>
        <div className="card">
          <h3 className="font-semibold">2. Verify</h3>
          <p className="text-sm text-slate-300">
            The rules contract replays your moves for your address.
          </p>
        </div>
        <div className="card">
          <h3 className="font-semibold">3. Own</h3>
          <p className="text-sm text-slate-300">
            A collectible with its full history, on Stellar testnet.
          </p>
        </div>
      </section>

      <section className="text-xs text-slate-500">
        <p>
          Limits: a proven win shows the moves are correct, not that a human played; bots can solve
          both games. Extra wallets can claim extra items. Contracts are unaudited and run on
          testnet only.
        </p>
      </section>
    </div>
  );
}
