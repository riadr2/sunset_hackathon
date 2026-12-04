import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { notificationKeys, reservationKeys, roomKeys, ticketKeys } from "@/shared/lib/query-keys";
import { connectEvents } from "@/shared/lib/sse";
import { useTelemetry } from "@/stores/telemetry";

export function SSEProvider() {
  const qc = useQueryClient();

  useEffect(
    () =>
      connectEvents((e) => {
        useTelemetry.getState().markEvent();
        if (e.type === "reservation" || e.type === "series") {
          void qc.invalidateQueries({ queryKey: reservationKeys.all });
          void qc.invalidateQueries({ queryKey: roomKeys.all });
          void qc.invalidateQueries({ queryKey: notificationKeys.all });
          void qc.invalidateQueries({ queryKey: roomKeys.stats() });
        }
        if (e.type === "ticket") {
          void qc.invalidateQueries({ queryKey: ticketKeys.all });
          void qc.invalidateQueries({ queryKey: roomKeys.all });
          void qc.invalidateQueries({ queryKey: notificationKeys.all });
          void qc.invalidateQueries({ queryKey: roomKeys.stats() });
        }
      }),
    [qc]
  );

  return null;
}