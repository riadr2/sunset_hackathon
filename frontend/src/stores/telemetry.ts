import { create } from "zustand";

interface TelemetryState {
  lastMs: number | null;
  withinBudget: boolean | null;
  budgetMs: number;
  sse: "connecting" | "open" | "retrying" | "off";
  lastEventAt: number | null;
  record: (ms: number, budget: number) => void;
  setSse: (s: TelemetryState["sse"]) => void;
  markEvent: () => void;
}

export const useTelemetry = create<TelemetryState>((set) => ({
  lastMs: null,
  withinBudget: null,
  budgetMs: 300,
  sse: "connecting",
  lastEventAt: null,
  record: (ms, budget) =>
    set({
      lastMs: ms,
      withinBudget: ms <= budget,
      budgetMs: budget,
    }),
  setSse: (sse) => set({ sse }),
  markEvent: () => set({ lastEventAt: Date.now() }),
}));