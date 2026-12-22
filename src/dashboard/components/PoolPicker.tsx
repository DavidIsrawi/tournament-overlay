import type { BracketPool } from "../helpers.ts";
import { useEffect, useRef, type ReactNode } from "react";

export function PoolPicker({
  pools,
  selectedId,
  disabled,
  onSelect,
}: {
  readonly pools: readonly BracketPool[];
  readonly selectedId: string | null;
  readonly disabled: boolean;
  readonly onSelect: (poolId: string) => void;
}): ReactNode {
  const row = useRef<HTMLDivElement>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // scrollIntoView could also move the page, so scroll only the row.
    if (row.current !== null && selectedButton.current !== null) {
      const { offsetLeft, offsetWidth } = selectedButton.current;
      row.current.scrollLeft = offsetLeft - (row.current.clientWidth - offsetWidth) / 2;
    }
  }, [selectedId]);

  if (pools.length === 0) return null;
  return (
    <div className="pool-picker" role="group" aria-label="Pools" ref={row}>
      {pools.map((pool) => {
        const selected = pool.id === selectedId;
        return (
          <button
            className="button button--quiet button--small"
            type="button"
            key={pool.id}
            ref={selected ? selectedButton : undefined}
            aria-pressed={selected}
            disabled={disabled}
            onClick={selected ? undefined : () => onSelect(pool.id)}
          >
            {pool.label}
          </button>
        );
      })}
    </div>
  );
}
