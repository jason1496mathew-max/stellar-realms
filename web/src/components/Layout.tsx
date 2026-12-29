import { Link, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AccountBar } from './AccountBar.tsx';
import { Icon } from './art/Icon.tsx';

const NAV = [
  { to: '/hub', label: 'Command', icon: 'command' },
  { to: '/explore', label: 'Explorer', icon: 'explorer' },
  { to: '/boss', label: 'Boss Arena', icon: 'cross' },
  { to: '/puzzle', label: 'Rune Vault', icon: 'collection' },
  { to: '/collection', label: 'Collection', icon: 'collection' },
  { to: '/market', label: 'Market', icon: 'market' },
] as const;

const SYS: Record<string, string> = {
  '/hub': '01 — COMMAND HUB',
  '/explore': '02 — GALAXY EXPLORER',
  '/boss': '01 / A — BOSS ARENA',
  '/puzzle': '01 / B — RUNE VAULT',
  '/collection': '03 — COLLECTION',
  '/market': '04 — MARKETPLACE',
};

export function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isFullBleed = pathname === '/' || pathname === '/hub' || pathname === '/explore';
  const sys = pathname.startsWith('/item/') ? '03 / FILE — ITEM' : (SYS[pathname] ?? 'SYS');

  return (
    <div className="flex min-h-screen flex-col">
      {!isFullBleed && (
        <header className="border-b-2 border-ink bg-paper">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 sm:px-8">
            <Link
              to="/hub"
              className="flex min-h-[64px] items-center gap-3"
              aria-label="Stellar Realms command hub"
            >
              <span className="grid size-9 place-items-center bg-ink text-paper">
                <Icon name="logo" size={21} />
              </span>
              <span className="font-pixel text-[24px] leading-[0.78] font-bold tracking-[-0.03em] uppercase">
                Stellar
                <br />
                Realms
              </span>
            </Link>

            <nav
              aria-label="Flight terminal"
              className="order-3 flex min-w-0 basis-full flex-wrap items-center gap-x-1 border-t border-ink/30 py-2 md:order-none md:basis-auto md:border-0 md:py-0"
            >
              {NAV.map((item) => {
                const active =
                  pathname === item.to ||
                  (item.to === '/collection' && pathname.startsWith('/item/'));
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-11 items-center px-2 text-sm font-bold uppercase hover:underline sm:px-3 ${
                      active ? 'bg-ink text-paper' : ''
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="py-1">
              <AccountBar />
            </div>
          </div>
        </header>
      )}

      <main
        className={
          isFullBleed ? 'relative flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-12 sm:px-8'
        }
      >
        {!isFullBleed && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs font-bold uppercase tracking-[0.09em] sm:text-sm">
            <span className="flex items-center gap-2">
              <Icon name="cross" size={15} /> SYS / {sys}
            </span>
            <span className="hidden sm:block">STELLAR TESTNET // SESSION ACTIVE</span>
          </div>
        )}
        {children}
      </main>

      {!isFullBleed && (
        <footer className="border-t-2 border-ink bg-paper">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-4 text-xs font-bold uppercase tracking-wide sm:px-8">
            <span>
              Testnet only. Contracts are unaudited. A proven win does not prove a human played.
            </span>
            <span className="flex items-center gap-2">
              <Icon name="logo" size={14} /> Stellar Realms / Flight OS
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
