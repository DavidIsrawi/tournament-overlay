import type { BracketPool } from "../helpers.ts";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export const POOL_BUTTON_LIMIT = 8;

interface PoolPickerProps {
  readonly pools: readonly BracketPool[];
  readonly selectedId: string | null;
  readonly disabled: boolean;
  readonly onSelect: (poolId: string) => void;
}

export function PoolPicker(props: PoolPickerProps): ReactNode {
  return props.pools.length <= POOL_BUTTON_LIMIT
    ? <PoolButtons {...props} />
    : <PoolCombobox {...props} />;
}

function PoolButtons({ pools, selectedId, disabled, onSelect }: PoolPickerProps): ReactNode {
  return (
    <div className="pool-buttons" role="group" aria-label="Pools">
      {pools.map((pool) => {
        const selected = pool.id === selectedId;
        return (
          <button
            className="button button--quiet button--small"
            type="button"
            key={pool.id}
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

function PoolCombobox({ pools, selectedId, disabled, onSelect }: PoolPickerProps): ReactNode {
  const id = useId();
  // Null while closed, so the field shows the selected pool instead of a search.
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeOption = useRef<HTMLLIElement>(null);
  const open = query !== null && !disabled;
  const search = (query ?? "").trim().toLowerCase();
  const matches = pools.filter((pool) => pool.label.toLowerCase().includes(search));
  const active = open ? matches[activeIndex] : undefined;
  const selectedLabel = pools.find((pool) => pool.id === selectedId)?.label ?? "";

  useEffect(() => {
    activeOption.current?.scrollIntoView({ block: "nearest" });
  }, [active?.id]);

  const openAll = (): void => {
    setQuery("");
    setActiveIndex(Math.max(0, pools.findIndex((pool) => pool.id === selectedId)));
  };
  const choose = (pool: BracketPool): void => {
    setQuery(null);
    if (pool.id !== selectedId) onSelect(pool.id);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openAll();
      } else if (matches.length > 0) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex((activeIndex + step + matches.length) % matches.length);
      }
    } else if (event.key === "Enter" && active !== undefined) {
      event.preventDefault();
      choose(active);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setQuery(null);
    }
  };

  return (
    <div className="pool-combobox">
      <label htmlFor={`${id}-input`}>Pool</label>
      <div>
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={active === undefined ? undefined : `${id}-${active.id}`}
          disabled={disabled}
          value={query ?? selectedLabel}
          placeholder={selectedLabel}
          onFocus={(event) => event.currentTarget.select()}
          onClick={() => { if (!open) openAll(); }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setQuery(null)}
        />
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        <ul id={`${id}-list`} role="listbox" aria-label="Pools" hidden={!open}>
          {open && matches.map((pool) => (
            <li
              key={pool.id}
              id={`${id}-${pool.id}`}
              ref={pool === active ? activeOption : undefined}
              role="option"
              aria-selected={pool.id === selectedId}
              data-active={pool === active || undefined}
              // Keep focus in the field so blur does not close the list first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(pool)}
            >
              {pool.label}
              {pool.setsLoaded && (
                <small>{pool.sets.length} {pool.sets.length === 1 ? "set" : "sets"}</small>
              )}
            </li>
          ))}
        </ul>
        {open && matches.length === 0 && (
          <p role="status">No pools match</p>
        )}
      </div>
    </div>
  );
}
