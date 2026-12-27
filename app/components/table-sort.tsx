import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
type Value = string | number | null;

export function useTableSort<K extends string>(initial: K, descending = false) {
  const [sort, setSort] = useState({ key: initial, descending });
  function heading(key: K, label: string, className?: string) {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp;
    return (
      <th className={className} aria-sort={!active ? undefined : sort.descending ? "descending" : "ascending"}>
        <button className="sort-button" type="button"
          onClick={() => setSort({ key, descending: active && !sort.descending })}>
          {label} <Icon size={14} aria-hidden />
        </button>
      </th>
    );
  }
  function compare(a: Value, b: Value) {
    if (a === null || b === null) return Number(a === null) - Number(b === null);
    const result = typeof a === "number" && typeof b === "number"
      ? a - b : collator.compare(String(a), String(b));
    return sort.descending ? -result : result;
  }
  return { heading, key: sort.key, compare };
}

export function jumpTo(id: string) {
  requestAnimationFrame(() => {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  });
}
