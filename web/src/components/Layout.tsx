import { Link, NavLink, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AccountBar } from './AccountBar.tsx';

function navClass({ isActive }: { isActive: boolean }): string {
  return `rounded-lg px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] transition sm:px-3 ${
    isActive
      ? 'border border-cyan-300/30 bg-cyan-400/15 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.2)]'
      : 'border border-transparent text-slate-300 hover:border-white/10 hover:bg-white/5 hover:text-white'
  }`;
}

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const isExplore = pathname === '/explore';
  const isFullBleed = isHome || isExplore;

  return (
    <div className="flex min-h-screen flex-col">
      {!isExplore && (
      <header className="sticky top-0 z-50 border-b border-cyan-400/15 bg-[#040817]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-5">
          <Link to="/" className="mr-auto flex items-center gap-2">
            <span
              aria-hidden
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-300/30 bg-cyan-400/10 text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
            >
              ✦
            </span>
            <span className="text-sm font-black uppercase tracking-[0.22em] text-white sm:text-base">
              Stellar <span className="text-cyan-300">Realms</span>
            </span>
          </Link>
          <nav
            aria-label="Main"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-1 sm:order-none sm:w-auto"
          >
            <NavLink to="/explore" className={navClass}>
              Explore
            </NavLink>
            <NavLink to="/boss" className={navClass}>
              Boss
            </NavLink>
            <NavLink to="/puzzle" className={navClass}>
              Puzzle
            </NavLink>
            <NavLink to="/market" className={navClass}>
              Market
            </NavLink>
            <NavLink to="/collection" className={navClass}>
              Collection
            </NavLink>
          </nav>
          <AccountBar />
        </div>
      </header>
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
