import { useCallback, useEffect, useRef, useState } from 'react';
import {
  vectorFromDirections,
  type InputVector,
  type MoveDirection,
} from '../../game/explore.ts';

interface TouchControlsProps {
  disabled?: boolean;
  onChange: (vector: InputVector) => void;
}

const BUTTONS: readonly {
  direction: MoveDirection;
  label: string;
  glyph: string;
  position: string;
}[] = [
  { direction: 'up', label: 'Move up', glyph: '▲', position: 'col-start-2 row-start-1' },
  { direction: 'left', label: 'Move left', glyph: '◀', position: 'col-start-1 row-start-2' },
  { direction: 'down', label: 'Move down', glyph: '▼', position: 'col-start-2 row-start-3' },
  { direction: 'right', label: 'Move right', glyph: '▶', position: 'col-start-3 row-start-2' },
];

/**
 * On-screen directional pad for touch screens. It also works with a mouse
 * and with Space/Enter when a pad button has keyboard focus.
 */
export function TouchControls({ disabled = false, onChange }: TouchControlsProps) {
  const pointers = useRef(new Map<number, MoveDirection>());
  const [active, setActive] = useState<MoveDirection[]>([]);

  const emit = useCallback(() => {
    const directions = [...pointers.current.values()];
    setActive([...new Set(directions)]);
    onChange(vectorFromDirections(directions));
  }, [onChange]);

  useEffect(() => {
    if (!disabled) return;
    if (pointers.current.size > 0) {
      pointers.current.clear();
      emit();
    }
  }, [disabled, emit]);

  const press = (id: number, direction: MoveDirection) => {
    if (disabled) return;
    pointers.current.set(id, direction);
    emit();
  };

  const release = (id: number) => {
    if (!pointers.current.delete(id)) return;
    emit();
  };

  return (
    <div
      role="group"
      aria-label="Touch movement controls"
      className="pointer-events-auto grid touch-none grid-cols-3 grid-rows-3 gap-1.5 select-none"
    >
      {BUTTONS.map((button, index) => {
        const keyboardId = -1 - index;
        const isActive = active.includes(button.direction);
        return (
          <button
            key={button.direction}
            type="button"
            disabled={disabled}
            aria-label={button.label}
            className={`flex h-11 w-11 touch-none items-center justify-center rounded-xl border text-sm font-bold backdrop-blur-sm transition-colors select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 ${
              button.position
            } ${
              isActive
                ? 'border-cyan-200/80 bg-cyan-400/30 text-white shadow-[0_0_18px_rgba(34,211,238,0.45)]'
                : 'border-cyan-300/25 bg-slate-950/75 text-cyan-100 hover:bg-cyan-400/15'
            }`}
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              press(event.pointerId, button.direction);
            }}
            onPointerUp={(event) => release(event.pointerId)}
            onPointerCancel={(event) => release(event.pointerId)}
            onLostPointerCapture={(event) => release(event.pointerId)}
            onKeyDown={(event) => {
              if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
                event.preventDefault();
                press(keyboardId, button.direction);
              }
            }}
            onKeyUp={(event) => {
              if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                release(keyboardId);
              }
            }}
            onBlur={() => release(keyboardId)}
          >
            <span aria-hidden>{button.glyph}</span>
          </button>
        );
      })}
      <span
        aria-hidden
        className="col-start-2 row-start-2 h-2 w-2 self-center justify-self-center rounded-full bg-cyan-300/50"
      />
    </div>
  );
}
