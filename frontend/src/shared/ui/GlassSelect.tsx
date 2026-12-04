import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface GlassOption {
  value: string;
  label: string;
}

export function GlassSelect({
  value,
  onChange,
  options,
  placeholder,
  className = "",
}: {
  value: string;
  onChange: (val: string) => void;
  options: GlassOption[];
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const current = options.find((o) => o.value === value);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/25 bg-white/[0.12] px-3 py-2 text-xs font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-xl transition-colors hover:bg-white/[0.18]"
      >
        <span className="truncate">{current?.label || placeholder || "Select..."}</span>
        <ChevronDown className={`size-3.5 shrink-0 text-white/70 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="animate-auth-enter absolute start-0 z-50 mt-1.5 max-h-64 w-full min-w-[200px] overflow-y-auto rounded-xl border border-white/25 bg-black/70 p-1 text-xs text-white shadow-2xl backdrop-blur-2xl">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start transition-colors ${
                  active ? "bg-white/20 font-semibold text-white" : "text-white/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="size-3.5 shrink-0 text-teal-300" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}