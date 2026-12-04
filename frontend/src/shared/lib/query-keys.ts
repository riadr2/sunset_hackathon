export const roomKeys = {
  all: ["rooms"] as const,
  search: (p: Record<string, any>) => [...roomKeys.all, "search", p] as const,
  detail: (code: string) => [...roomKeys.all, "detail", code] as const,
  door: (code: string) => [...roomKeys.all, "door", code] as const,
  stats: () => ["stats"] as const,
};

export const reservationKeys = {
  all: ["reservations"] as const,
  list: (f: Record<string, any>) => [...reservationKeys.all, "list", f] as const,
};

export const ticketKeys = {
  all: ["tickets"] as const,
  list: (f: Record<string, any>) => [...ticketKeys.all, "list", f] as const,
};

export const notificationKeys = {
  all: ["notifications"] as const,
};