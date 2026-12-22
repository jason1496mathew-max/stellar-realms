import { Link, NavLink } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AccountBar } from './AccountBar.tsx';

function navClass({ isActive }: { isActive: boolean }): string {
  return `rounded-lg px-3 py-2 text-sm font-medium ${
    isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-900 hover:text-white'
  }`;
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-800 bg-slate-950/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 p-4">
          <Link to="/" className="mr-auto flex items-center gap-2 text-lg font-bold">
            <span aria-hidden className="text-indigo-400">
              ✦
            </span>
            Stellar Realms
          </Link>
          <nav className="flex items-center gap-1">
            <NavLink to="/boss" className={navClass}>
              Boss
            </NavLink>
            <NavLink to="/puzzle" className={navClass}>
              Puzzle
            </NavLink>
            <NavLink to="/market" className={navClass}>
              Market
            </NavLink>
          </nav>
          <AccountBar />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-16">{children}</main>
      <footer className="border-t border-slate-800 p-4 text-center text-xs text-slate-500">
        Testnet only. Contracts are unaudited. A proven win does not prove a human played.
      </footer>
    </div>
  );
}
