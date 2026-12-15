"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { HOST_STATUSES } from "@/lib/host-meta";
import { cn } from "@/lib/utils";

const natural = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const ranks = new Map<string, number>(HOST_STATUSES.map((value, index) => [value, index]));
const rank = (value: string) => ranks.get(value) ?? ranks.size;

export function compareServiceValues(a: string | null, b: string | null, ascending: boolean, status = false) {
  // Keep missing values last in either direction.
  if (!a || !b) return Number(!a) - Number(!b);
  const order = status ? rank(a) - rank(b) : natural.compare(a, b);
  return ascending ? order : -order;
}

export function useServiceSort<Key extends string>(initial: Key) {
  const [sort, setSort] = useState({ key: initial, ascending: true });

  function header(key: Key, label: string, className?: string) {
    const active = sort.key === key;
    const Arrow = !active ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown;
    return (
      <th scope="col" aria-sort={active ? (sort.ascending ? "ascending" : "descending") : undefined}
        className={cn("px-3 py-2 font-medium", className)}>
        <button type="button" className="inline-flex items-center gap-1.5 uppercase tracking-wider hover:text-brass"
          onClick={() => setSort({ key, ascending: !active || !sort.ascending })}>
          {label}
          <Arrow className={cn("h-3.5 w-3.5", active ? "text-brass" : "opacity-50")} aria-hidden />
        </button>
      </th>
    );
  }

  return { ...sort, header };
}
