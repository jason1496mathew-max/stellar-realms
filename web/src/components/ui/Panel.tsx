import type { ReactNode } from 'react';

interface PanelProps {
  heading?: string;
  meta?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Paper-and-ink panel: hard ink border, paper face, square hard shadow. */
export function Panel({
  heading,
  meta,
  action,
  children,
  className = '',
  bodyClassName = '',
}: PanelProps) {
  return (
    <section className={`panel ${className}`}>
      {(heading || meta || action) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-4 py-3">
          {heading && (
            <h2 className="font-pixel text-2xl leading-none font-bold tracking-[-0.02em] uppercase">
              {heading}
            </h2>
          )}
          {action ?? (meta && <span className="label">{meta}</span>)}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
