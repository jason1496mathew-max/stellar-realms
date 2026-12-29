import type { ReactNode } from 'react';

interface PageHeaderProps {
  code: string;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}

/** Title band in the design system: small code line, big pixel title, optional actions. */
export function PageHeader({ code, title, description, children }: PageHeaderProps) {
  return (
    <div className="mb-6 border-y-2 border-ink bg-paper py-5 sm:py-7">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="label mb-2">{code}</p>
          <h1 className="font-pixel text-[clamp(2.4rem,7vw,4.5rem)] leading-[0.92] font-bold tracking-[-0.035em] uppercase">
            {title}
          </h1>
          {description && <p className="mt-3 max-w-3xl text-sm sm:text-base">{description}</p>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2 pb-1">{children}</div>}
      </div>
    </div>
  );
}
