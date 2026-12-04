import { format } from "date-fns";
import { fr } from "date-fns/locale";

const TIME_RE = /^(\d{2}):(\d{2})/;

export function fmtTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime()) && typeof iso === "string") {
    const m = TIME_RE.exec(iso);
    if (m) return `${m[1]}:${m[2]}`;
  }
  return format(d, "HH:mm");
}

export function fmtDate(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return format(d, "d MMM yyyy", { locale: fr });
}

export function fmtDayShort(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return format(d, "EEE d MMM", { locale: fr });
}

export function fmtDateTime(iso: string | Date): string {
  return `${fmtDate(iso)} · ${fmtTime(iso)}`;
}

export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function fmtNum(n: number): string {
  return new Intl.NumberFormat("fr-FR").format(n);
}

export function fmtDzd(n: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(n)} DA`;
}