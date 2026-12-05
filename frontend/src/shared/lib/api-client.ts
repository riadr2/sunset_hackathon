import { createParser } from "eventsource-parser";
import type {
  AppNotification,
  AuditLogEntry,
  BuildingUnit,
  DemoAccountInfo,
  DoorInfo,
  HierarchyFaculty,
  MaintenanceTicket,
  PreventiveContract,
  PriorityRule,
  RankedRoom,
  Reservation,
  SearchResult,
  Stats,
} from "@/shared/types/api";
import { useSession } from "@/stores/session";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: any
  ) {
    super(`API ${status}`);
    this.name = "ApiError";
  }
}

const BASE = "/api/v1";

function buildQuery(params?: Record<string, any>): string {
  if (!params) return "";
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : "";
}

async function req<T>(
  path: string,
  init: RequestInit = {},
  params?: Record<string, any>,
  extraHeaders: Record<string, string> = {}
): Promise<{ data: T; queryMs: number | null }> {
  const { token } = useSession.getState();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
    ...extraHeaders,
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${path}${buildQuery(params)}`, { ...init, headers });
  const rawMs = res.headers.get("x-query-time-ms");
  const queryMs = rawMs !== null && Number.isFinite(Number(rawMs)) ? Number(rawMs) : null;

  if (res.status === 401 && !path.startsWith("/auth/")) {
    useSession.getState().logout();
    throw new ApiError(401, { message: "Session expirée" });
  }

  if (!res.ok) {
    let detail: any = null;
    try {
      const body = await res.json();
      detail = body.detail ?? body;
    } catch {
      detail = { message: res.statusText };
    }
    throw new ApiError(res.status, detail);
  }

  const data = (await res.json()) as T;
  return { data, queryMs };
}

function postJson<T>(path: string, body?: any, extraHeaders: Record<string, string> = {}): Promise<T> {
  return req<T>(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    },
    undefined,
    extraHeaders
  ).then((r) => r.data);
}

function patchJson<T>(path: string, body?: any): Promise<T> {
  return req<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  }).then((r) => r.data);
}

function delJson<T>(path: string): Promise<T> {
  return req<T>(path, { method: "DELETE" }).then((r) => r.data);
}

export const api = {
  // Advanced Auth (Discovery, Argon2, TOTP 2FA, WebAuthn Passkeys, QR SSE)
  demoUsers: () => req<(DemoAccountInfo & { totp_enabled?: boolean })[]>("/auth/demo-users").then((r) => r.data),
  discover: (login: string) => req<any>("/auth/discover", {}, { login }).then((r) => r.data),
  authMe: () => req<any>("/auth/me").then((r) => r.data),
  login: (login: string, password: string) => postJson<any>("/auth/login", { login, password }),
  send2faEmailOtp: (challenge_token: string) => postJson<any>("/auth/2fa/email-otp", { challenge_token }),
  verify2fa: (challenge_token: string, code: string) => postJson<any>("/auth/2fa/verify", { challenge_token, code }),
  setup2fa: () => postJson<{ secret: string; otpauth_uri: string }>("/auth/2fa/setup"),
  confirm2fa: (secret: string, code: string) => postJson<any>("/auth/2fa/confirm", { secret, code }),
  disable2fa: () => postJson<any>("/auth/2fa/disable"),

  webauthnRegBegin: () => postJson<any>("/auth/webauthn/register/begin"),
  webauthnRegComplete: (challenge_id: string, credential: any, device_name: string) =>
    postJson<any>("/auth/webauthn/register/complete", { challenge_id, credential, device_name }),
  webauthnLoginBegin: (login = "") => postJson<any>("/auth/webauthn/login/begin", { login }),
  webauthnLoginComplete: (challenge_id: string, credential: any) =>
    postJson<any>("/auth/webauthn/login/complete", { challenge_id, credential }),
  deletePasskey: (id: number) => delJson<any>(`/auth/webauthn/${id}`),

  qrInit: () => postJson<{ session_id: string; expires_at: string; ttl_seconds: number }>("/auth/qr/init"),
  qrScan: (sid: string) => postJson<any>(`/auth/qr/${sid}/scan`),
  qrApprove: (sid: string, login: string, password: string) =>
    postJson<any>(`/auth/qr/${sid}/approve`, { login, password }),

  // Meta, RBAC & Notifications
  stats: () => req<Stats>("/stats").then((r) => r.data),
  buildings: () => req<BuildingUnit[]>("/buildings").then((r) => r.data),
  hierarchy: () => req<HierarchyFaculty[]>("/hierarchy").then((r) => r.data),
  timetablesPrograms: () => req<any>("/timetables/programs").then((r) => r.data),
  priorityRules: () => req<PriorityRule[]>("/priority-rules").then((r) => r.data),
  updatePriorityRule: (type: string, body: { rank: number; auto_confirm: boolean }) =>
    patchJson<PriorityRule>(`/priority-rules/${type}`, body),
  auditLogs: (limit = 80) => req<AuditLogEntry[]>("/audit-logs", {}, { limit }).then((r) => r.data),

  notifications: (channel = "in_app") =>
    req<AppNotification[]>("/notifications", {}, { channel }).then((r) => r.data),
  notificationsOutbox: (channel = "") =>
    req<AppNotification[]>("/notifications/outbox", {}, { channel }).then((r) => r.data),
  readAllNotifications: () => postJson<any>("/notifications/read-all"),

  aiSolveExamsStream: async (
    payload: {
      week1_start: string;
      delegate_notes: string;
      teacher_notes: string;
      prompt?: string;
      history?: { role: string; content: string }[];
      custom_cohorts?: any;
    },
    onEvent: (ev: any) => void
  ) => {
    const { token } = useSession.getState();
    const res = await fetch(`${BASE}/exams/ai-solve-stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.body) throw new ApiError(res.status, { message: "AI Exam Solver stream failed" });

    const parser = createParser({
      onEvent: (event) => {
        if (!event.data || event.data === "[DONE]") return;
        try {
          onEvent(JSON.parse(event.data));
        } catch {
          // ignore keepalive
        }
      },
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (value) parser.feed(decoder.decode(value, { stream: !done }));
      if (done) {
        parser.feed(decoder.decode());
        break;
      }
    }
  },

  createExamProposal: (body: any) => postJson<any>("/exams/proposals/new", body),
  patchExamProposal: (id: number, body: any) => patchJson<any>(`/exams/proposals/${id}`, body),
  deleteExamProposal: (id: number) => delJson<any>(`/exams/proposals/${id}`),

  // Local Campus AI
  executeAiAction: (action: any) => postJson<any>("/ai/execute-action", { action }),
  askCampus: (prompt: string, lang: string, history: { role: string; content: string }[] = [], prev_extracted: Record<string, any> = {}, page_context: string = "/") =>
    postJson<any>("/ai/ask", { prompt, lang, history, prev_extracted, page_context }),
  askCampusStream: async (
    payload: { prompt: string; lang: string; history: { role: string; content: string }[]; prev_extracted: Record<string, any>; page_context: string },
    onEvent: (ev: any) => void
  ) => {
    const { token } = useSession.getState();
    const res = await fetch(`${BASE}/ai/ask-stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.body) throw new ApiError(res.status, { message: "AI stream failed" });

    const parser = createParser({
      onEvent: (event) => {
        if (!event.data || event.data === "[DONE]") return;
        try {
          onEvent(JSON.parse(event.data));
        } catch {
          // ignore keepalive or malformed frame
        }
      },
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (value) parser.feed(decoder.decode(value, { stream: !done }));
      if (done) {
        parser.feed(decoder.decode());
        break;
      }
    }
  },

  // Campus Vault Extended Controls
  deleteRoom: (code: string) => delJson<any>(`/rooms/${code}`),
  updateUnit: (code: string, body: any) => patchJson<any>(`/patrimoine/units/${code}`, body),
  deleteUnit: (code: string) => delJson<any>(`/patrimoine/units/${code}`),
  vaultUsers: () => req<any[]>("/vault/users").then((r) => r.data),
  createVaultUser: (body: any) => postJson<any>("/vault/users", body),
  updateVaultUser: (id: number, body: any) => patchJson<any>(`/vault/users/${id}`, body),
  deleteVaultUser: (id: number) => delJson<any>(`/vault/users/${id}`),
  vaultBackup: () => req<any>("/vault/export-json").then((r) => r.data),
  vaultRestore: (jsonPayload: any) => postJson<any>("/vault/import-json", jsonPayload),
  // M1 Rooms & Door
  search: (params: Record<string, any>, signal?: AbortSignal) =>
    req<SearchResult>("/rooms/search", { signal }, params),
  rooms: () => req<RankedRoom[]>("/rooms").then((r) => r.data),
  room: (code: string) => req<RankedRoom>(`/rooms/${code}`).then((r) => r.data),
  createRoom: (body: any) => postJson<RankedRoom>("/rooms", body),
  patchRoom: (code: string, body: any) => patchJson<RankedRoom>(`/rooms/${code}`, body),
  door: (code: string) => req<DoorInfo>(`/salles/${code}/porte`).then((r) => r.data),
  verifyQr: (qrToken: string) => req<any>(`/verify/${qrToken}`).then((r) => r.data),

  // M2 & M5 Bookings
  roomAvailability: (code: string, params: Record<string, any>) =>
    req<any>(`/rooms/${code}/availability`, {}, params).then((r) => r.data),
  reservations: (params: Record<string, any> = {}) =>
    req<Reservation[]>("/reservations", {}, params).then((r) => r.data),
  createReservation: (body: any, idempotencyKey?: string) =>
    postJson<Reservation>("/reservations", body, idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
  decideReservation: (id: number, decision: string, motif: string) =>
    postJson<Reservation>(`/reservations/${id}/decision`, { decision, motif }),
  createSeries: (body: any) => postJson<any>("/reservations/series", body),

  // M4 & M9 Maintenance
  tickets: (params: Record<string, any> = {}) =>
    req<MaintenanceTicket[]>("/tickets", {}, params).then((r) => r.data),
  createTicket: (body: any) => postJson<MaintenanceTicket>("/tickets", body),
  planTicket: (number: string, body: any) => postJson<any>(`/tickets/${number}/plan`, body),
  progressTicket: (number: string, progress: number, note: string) =>
    postJson<MaintenanceTicket>(`/tickets/${number}/progress`, { progress, note }),
  closeTicket: (number: string, final_cost_dzd: number, note: string) =>
    postJson<MaintenanceTicket>(`/tickets/${number}/close`, { final_cost_dzd, note }),

  validateR7Mgx: (quote_dzd: number) => postJson<any>(`/mocks/r7-mgx/validate?quote_dzd=${quote_dzd}`),
  contracts: () => req<PreventiveContract[]>("/contracts").then((r) => r.data),
  createContract: (body: any) => postJson<PreventiveContract>("/contracts", body),

  // M7 & M8
  patrimoineUnits: () => req<BuildingUnit[]>("/patrimoine/units").then((r) => r.data),
  createUnit: (body: any) => postJson<BuildingUnit>("/patrimoine/units", body),
  uploadPlan: async (code: string, file: File) => {
    const { token } = useSession.getState();
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${BASE}/patrimoine/units/${code}/plan`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
    return res.json();
  },
  annualReport: () => req<any>("/patrimoine/annual-report").then((r) => r.data),
  occupancyReport: () => req<any>("/reports/occupancy").then((r) => r.data),
};