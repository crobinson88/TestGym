"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";

export function ChipInput({ label, hint, values, onChange, placeholder }: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const add = () => {
    const parts = text.split(",").map((s) => s.trim()).filter(Boolean);
    const next = [...values];
    for (const p of parts) if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setText("");
  };
  return (
    <div>
      <label htmlFor={id} className="text-name">{label}</label>
      {hint && <p className="text-detail text-muted" id={`${id}-hint`}>{hint}</p>}
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-2 rounded-xl border border-line px-2 py-1 focus-within:border-accent">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pr-1 pl-4 text-detail font-semibold text-accent-press">
            {v}
            <button
              type="button"
              onClick={() => onChange(values.filter((x) => x !== v))}
              aria-label={`Remove ${v}`}
              className="grid size-8 place-items-center rounded-full hover:bg-white"
            >
              <X aria-hidden className="size-4" />
            </button>
          </span>
        ))}
        <input
          id={id}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            } else if (e.key === "Backspace" && !text && values.length) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={() => text.trim() && add()}
          placeholder={values.length ? "" : placeholder}
          className="min-h-9 min-w-32 flex-1 bg-transparent px-2 text-body outline-none placeholder:text-muted"
        />
      </div>
    </div>
  );
}
