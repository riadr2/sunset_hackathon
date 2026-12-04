import { create } from "zustand";

export const OPEN = 8 * 60;
export const CLOSE = 18 * 60;

function clamp(m: number) {
  return Math.min(CLOSE, Math.max(OPEN, m));
}

function nowMinutes() {
  const d = new Date();
  return clamp(d.getHours() * 60 + d.getMinutes());
}

function localTodayISO() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

interface ClockState {
  minutes: number;
  date: string;
  setMinutes: (m: number) => void;
  setDate: (iso: string) => void;
}

export const useClock = create<ClockState>((set) => ({
  minutes: nowMinutes(),
  date: localTodayISO(),
  setMinutes: (m) => set({ minutes: clamp(m) }),
  setDate: (date) => set({ date }),
}));

export function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}