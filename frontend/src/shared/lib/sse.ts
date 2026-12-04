import { useTelemetry } from "@/stores/telemetry";

export interface SSEMessage {
  type: "reservation" | "ticket" | "series" | "connected";
  action?: string;
  room_code?: string;
}

export function connectEvents(onEvent: (e: SSEMessage) => void): () => void {
  let es: EventSource | null = null;
  let attempt = 0;
  let closed = false;
  let timer: number | undefined;

  const connect = () => {
    if (closed) return;
    useTelemetry.getState().setSse(attempt === 0 ? "connecting" : "retrying");
    es = new EventSource("/api/v1/events");
    es.onopen = () => {
      attempt = 0;
      useTelemetry.getState().setSse("open");
    };
    es.onmessage = (m) => {
      try {
        onEvent(JSON.parse(m.data) as SSEMessage);
      } catch {
        // ignore malformed frames
      }
    };
    es.onerror = () => {
      es?.close();
      if (closed) return;
      const delay = Math.min(30_000, 1000 * 2 ** attempt++);
      timer = window.setTimeout(connect, delay);
    };
  };

  connect();

  return () => {
    closed = true;
    clearTimeout(timer);
    es?.close();
  };
}