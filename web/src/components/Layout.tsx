import { Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AccountBar } from './AccountBar.tsx';

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isFullBleed = pathname === '/';

  return (
    <div className="flex min-h-screen flex-col">
      {!isFullBleed && (
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 pt-3 pb-1">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-100 transition hover:bg-cyan-400/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
          >
            <span aria-hidden>←</span> Galaxy map
          </Link>
          <AccountBar />
        </div>
      )}
      <main className={isFullBleed ? 'relative flex-1' : 'mx-auto w-full max-w-5xl flex-1 p-4 pb-16'}>
        {children}
      </main>
      {!isFullBleed && (
        <footer className="border-t border-slate-800 p-4 text-center text-xs text-slate-500">
          Testnet only. Contracts are unaudited. A proven win does not prove a human played.
        </footer>
      )}
    </div>
  );
}
