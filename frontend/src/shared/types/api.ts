export type RoleCode = "A1" | "A2" | "A3" | "N1" | "N2" | "N3" | "N4" | "W1" | "FLIB" | "FSPO" | "FRES" | "SUP";

export interface DemoAccountInfo {
  role: RoleCode;
  name: string;
  login: string;
  department: string;
  powers: string;
}

export const MANAGER_ROLES: RoleCode[] = ["A3", "N1", "N2", "N3", "SUP"];

export const USAGE_LABELS: Record<string, string> = {
  cours_regulier: "Cours régulier",
  examen: "Examen",
  evenement: "Événement",
  reunion: "Réunion",
  usage_libre: "Usage libre",
};

export interface RankedRoom {
  code: string;
  name: string;
  space_type: string;
  type_label: string;
  faculty?: string;
  bloc?: string;
  building_code: string;
  building_name: string;
  floor: number;
  floor_label: string;
  capacity_nom: number;
  capacity_max: number;
  equipment: Record<string, boolean>;
  department: string;
  manager: string;
  status: "disponible" | "maintenance";
  surface_m2: number;
  built_year: number;
  free_now: boolean;
  next_busy_at: string | null;
  free_until: string | null;
  slot_state: string;
  reclaimable?: boolean;
  occupant_usage?: string;
  occupant_motive?: string;
  active_tickets_count: number;
  is_best_match?: boolean;
  best_match_reason?: string;
  total_maintenance_cost_dzd?: number;
  fit_pct?: number | null;
  software_tags?: string;
}

export interface RoomPair {
  building_code: string;
  floor: number;
  floor_label: string;
  combined_capacity: number;
  room_a: RankedRoom;
  room_b: RankedRoom;
}

export interface SearchResult {
  rooms: RankedRoom[];
  total: number;
  query_ms: number;
  budget_ms: number;
  within_budget: boolean;
  pairs?: RoomPair[];
}

export interface DoorSession {
  title: string;
  group_name: string;
  teacher: string;
  starts_at: string;
  ends_at: string;
}

export interface DoorInfo {
  code: string;
  name: string;
  type_label: string;
  floor_label: string;
  building_name: string;
  capacity_nom: number;
  equipment: Record<string, boolean>;
  status: string;
  now_state: "libre" | "occupe" | "maintenance";
  current: DoorSession | null;
  next_free_from: string;
  next_free_until: string | null;
  next_sessions: DoorSession[];
  manager: string;
}

export interface BuildingUnit {
  id: number;
  code: string;
  name: string;
  unit_type: string;
  parent_code: string | null;
  floors: number;
  surface_m2: number;
  built_year: number;
  condition_state: string;
  estimated_value_dzd: number;
  affectation: string;
  plan_filename: string;
  plan_url: string;
}

export interface PriorityRule {
  usage_type: string;
  label: string;
  rank: number;
  auto_confirm: boolean;
}

export interface WorkflowStep {
  step: string;
  at: string | null;
  done: boolean;
  actor: string;
}

export interface Reservation {
  id: number;
  room_code: string;
  starts_at: string;
  ends_at: string;
  usage: string;
  effectif: number;
  motive: string;
  group_name: string;
  teacher: string;
  demandeur: string;
  department: string;
  status: "demandee" | "confirmee" | "refusee" | "annulee" | "arbitrage";
  arbitrage_required: boolean;
  arbitrage_level: string;
  displaced_reservation_id: number | null;
  refus_motif: string;
  series_id: string | null;
  source: string;
  qr_token: string;
  workflow_timeline: WorkflowStep[];
  created_at: string;
}

export interface MaintenanceTicket {
  number: string;
  room_code: string;
  equipment: string;
  description: string;
  urgency: "basse" | "moyenne" | "haute";
  declarer: string;
  photo_data: string;
  status: "declared" | "planned" | "in_progress" | "closed";
  progress: number;
  provider: string;
  quote_dzd: number;
  final_cost_dzd: number;
  r7_mgx_status: "none" | "accord" | "refus";
  planned_start: string | null;
  planned_end: string | null;
  impacted_count: number;
  workflow_timeline: WorkflowStep[];
  created_at: string;
  closed_at: string | null;
}

export interface PreventiveContract {
  id: number;
  provider: string;
  subject: string;
  frequency_days: number;
  covered_rooms: string[];
  last_check_at: string;
  next_due_at: string;
  is_due_soon: boolean;
}

export interface AppNotification {
  id: number;
  login: string;
  channel: "in_app" | "email" | "sms";
  subject: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLogEntry {
  id: number;
  actor: string;
  actor_role: string;
  action: string;
  entity: string;
  entity_id: string;
  detail: string;
  created_at: string;
}

export interface Stats {
  faculty: string;
  buildings: number;
  rooms: number;
  rooms_maintenance: number;
  reservations: number;
  pending_arbitrage: number;
  tickets: number;
  open_tickets: number;
}
export interface HierarchyFaculty {
  faculty: string;
  room_count: number;
  departments: string[];
  blocs: { code: string; name: string; room_count: number }[];
}
