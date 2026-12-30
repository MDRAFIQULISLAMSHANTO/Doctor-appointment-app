"use client";
// t("Add medicine", "ওষুধ যোগ করুন") box. The doctor's own medicines come first with the dose they
// usually write, so one Enter fills the whole line.
import { useEffect, useId, useRef, useState } from "react";
import { Pill, Plus } from "lucide-react";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { digits } from "@/lib/i18n";
import type { Medicine } from "@/lib/doctor/types";

type Suggestion = Medicine & { source: "yours" | "list" | "catalog"; uses?: number; generic?: string | null; company?: string | null };

export function MedicinePicker({ onAdd }: { onAdd: (m: Medicine) => void }) {
  const { t, lang } = useLang();
  const listId = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/doctor/medicines?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : { medicines: [] }))
        .then((j) => {
          setItems(j.medicines ?? []);
          setActive(0);
        })
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, open]);

  const add = (m: Medicine) => {
    onAdd({ name: m.name, dosage: m.dosage, frequency: m.frequency, duration: m.duration, instructions: m.instructions });
    setQ("");
    ref.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const pick = open && items[active];
      if (pick && (q.trim() === "" || pick.name.toLowerCase().includes(q.trim().toLowerCase()))) add(pick);
      else if (q.trim()) add({ name: q.trim(), dosage: "", frequency: "", duration: "", instructions: "" });
    } else if (e.key === "Escape") setOpen(false);
  };

  const showList = open && items.length > 0;

  return (
    <div className="relative">
      <div className="flex h-11 items-center gap-2 rounded-control border border-dashed border-border-secondary bg-background-primary px-3 transition-colors focus-within:border-solid focus-within:border-brand-base focus-within:ring-2 focus-within:ring-brand-subtle">
        <Plus size={18} className="text-icon-brand" aria-hidden />
        <input
          ref={ref}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          placeholder={t("Add medicine: type a brand or generic name, then Enter", "ওষুধ যোগ করুন: ব্র্যান্ড বা জেনেরিক নাম লিখে Enter চাপুন")}
          aria-label={t("Add medicine", "ওষুধ যোগ করুন")}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-body-2 text-text-primary outline-none placeholder:text-text-tertiary focus-visible:shadow-none"
        />
      </div>
      {showList && (
        <ul id={listId} role="listbox" className="absolute inset-x-0 top-12 z-[var(--z-index-dropdown)] max-h-80 overflow-y-auto rounded-12 border border-border-tertiary bg-background-primary p-1 shadow-layered-md">
          {items.map((m, i) => (
            <li
              key={`${m.name}-${m.dosage}-${i}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(m)}
              onMouseEnter={() => setActive(i)}
              className={cx("flex cursor-pointer items-center gap-3 rounded-10 px-3 py-2", i === active && "bg-background-hover")}
            >
              <Pill size={16} className={m.source === "yours" ? "text-icon-brand" : "text-icon-tertiary"} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="text-label-3 font-medium text-text-primary">{m.name}</span>
                {m.dosage && <span className="text-body-3 text-text-secondary"> {m.dosage}</span>}
                {m.source === "yours" && (m.frequency || m.duration) && (
                  <span className="block truncate text-body-3 text-text-secondary">{[m.frequency, m.duration, m.instructions].filter(Boolean).join(" · ")}</span>
                )}
                {m.source === "catalog" && (m.generic || m.company) && (
                  <span className="block truncate text-body-3 text-text-secondary">{[m.generic, m.company].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              {m.source === "yours" && <span className="text-tiny text-text-tertiary">{t(`Used ${m.uses}×`, `${digits(lang, m.uses ?? 0)} বার দেওয়া`)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
