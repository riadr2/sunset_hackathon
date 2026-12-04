export interface ParsedPrompt {
  q: string;
  minCapacity: number;
  equipment: string[];
  types: string[];
  building: string;
  freeNowOnly: boolean;
  dateFrom: string;
  timeFrom: string;
}

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function parseCampusPrompt(raw: string): ParsedPrompt {
  const text = raw.trim();
  const low = text.toLowerCase();

  let minCapacity = 0;
  const equipment: string[] = [];
  const types: string[] = [];
  let building = "";
  let freeNowOnly = false;
  let dateFrom = "";
  let timeFrom = "";

  const capMatch = low.match(/(\d{2,3})\s*(seats?|places?|students?|مقعد|مقاعد|طالب)?/);
  if (capMatch && !low.includes(`:${capMatch[1]}`)) {
    const val = Number(capMatch[1]);
    if (val >= 5 && val <= 400) minCapacity = val;
  }

  if (/projector|vp|data\s*show|عارض|داتاشو|بروجكتور/.test(low)) equipment.push("vp");
  if (/smart\s*board|tbi|interactive|سبورة\s*ذكية/.test(low)) equipment.push("tbi");
  if (/\bac\b|air\s*con|clim|cooling|مكيف|تكييف/.test(low)) equipment.push("clim");
  if (/wheelchair|pmr|accessible|ramp|إعاقة|حركية|كرسي/.test(low)) equipment.push("pmr");
  if (/network|wifi|ethernet|internet|شبكة|انترنت/.test(low)) equipment.push("reseau");

  if (/amphi|lecture\s*hall|auditorium|مدرج/.test(low)) types.push("amphi");
  if (/\blab\b|labs|laboratory|مخبر|مخابر/.test(low)) types.push("labo");
  if (/\btd\b|\btp\b|classroom|قاعة/.test(low)) types.push("td_tp");
  if (/meeting|reunion|اجتماع/.test(low)) types.push("reunion");
  if (/visio|video\s*conf|مرئي/.test(low)) types.push("visio");
  if (/sport|gym|رياض/.test(low)) types.push("sport");

  if (/building\s*a|b[aâ]timent\s*a|bloc\s*a|مبنى\s*(أ|a)/.test(low)) building = "A";
  else if (/building\s*b|b[aâ]timent\s*b|bloc\s*b|مبنى\s*(ب|b)/.test(low)) building = "B";
  else if (/building\s*c|complex\s*c|complexe\s*c|مبنى\s*(ج|c)|مركب/.test(low)) building = "C";

  if (/free\s*now|available\s*now|right\s*now|شاغر|شاغرة|متاحة\s*الآن|الآن/.test(low)) {
    freeNowOnly = true;
  }
  if (/tomorrow|غدا|غداً/.test(low)) {
    dateFrom = isoDateOffset(1);
  } else if (/today|اليوم/.test(low)) {
    dateFrom = isoDateOffset(0);
  }

  const timeMatch = low.match(/\b(\d{1,2})[:h](\d{2})?\b/);
  if (timeMatch) {
    const hh = Number(timeMatch[1]);
    const mm = Number(timeMatch[2] || "0");
    if (hh >= 7 && hh <= 20 && mm < 60) {
      timeFrom = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      if (!dateFrom) dateFrom = isoDateOffset(0);
    }
  } else if (/morning|صباح/.test(low)) {
    timeFrom = "10:00";
    if (!dateFrom) dateFrom = isoDateOffset(0);
  } else if (/afternoon|مساء/.test(low)) {
    timeFrom = "14:00";
    if (!dateFrom) dateFrom = isoDateOffset(0);
  }

  const codeMatch = text.match(/\b[A-Za-z]{2,5}-[A-Za-z0-9]{2,5}\b/);
  const q = codeMatch ? codeMatch[0].toUpperCase() : "";

  return {
    q,
    minCapacity,
    equipment,
    types,
    building,
    freeNowOnly,
    dateFrom,
    timeFrom,
  };
}
