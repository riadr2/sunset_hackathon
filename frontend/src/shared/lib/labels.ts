import type { Lang } from "./i18n";

const SPACE_TYPE_LABELS: Record<Lang, Record<string, string>> = {
  en: {
    amphi: "Lecture Hall",
    td: "TD Classroom",
    tp: "TP Practical Lab",
    td_tp: "TD / TP",
    labo: "Research Lab",
    reunion: "Meeting Room",
    visio: "Video Conference",
    sport: "Sports Hall",
  },
  ar: {
    amphi: "مدرج محاضرات",
    td: "قاعة أعمال موجهة (TD)",
    tp: "قاعة أعمال تطبيقية (TP)",
    td_tp: "أعمال موجهة / تطبيقية",
    labo: "مخبر بحث علمي",
    reunion: "قاعة اجتماعات",
    visio: "محاضرات مرئية",
    sport: "فضاء رياضي",
  },
};

const BUILDING_LABELS: Record<Lang, Record<string, string>> = {
  en: {
    AMPHI: "Amphitheaters & Audit",
    "BLOC-A": "Bloc A (AG-A)",
    "BLOC-B": "Bloc B (AG-B)",
    "BLOC-C": "Bloc C (ST)",
    "BLOC-D": "Bloc D (ST / Mines)",
    "BLOC-ELN": "Bloc ELN (Electronics)",
    "BLOC-H": "Bloc H (Tech)",
    "BLOC-J": "Bloc J (Tech)",
    "BLOC-G": "Bloc G (Mechanics)",
    "BLOC-I": "Bloc I (Sciences)",
    "BLOC-K": "Bloc K (Biologie)",
    "BLOC-MI": "Bloc MI (Maths)",
    "BLOC-S": "Bloc S",
    "BLOC-SNV": "Bloc SNV",
    "BLOC-CENTRAL": "Central Campus",
    LAB: "Labs & Computing Rooms",
  },
  ar: {
    AMPHI: "المدرجات وقاعات المحاضرات",
    "BLOC-A": "الجناح A",
    "BLOC-B": "الجناح B",
    "BLOC-C": "الجناح C (علوم وتكنولوجيا)",
    "BLOC-D": "الجناح D (علوم وتكنولوجيا)",
    "BLOC-ELN": "جناح الإلكترونيك ELN",
    "BLOC-H": "الجناح H",
    "BLOC-J": "الجناح J",
    "BLOC-G": "جناح الميكانيك G",
    "BLOC-I": "الجناح I (العلوم)",
    "BLOC-K": "الجناح K (البيولوجيا)",
    "BLOC-MI": "الجناح MI (الرياضيات)",
    "BLOC-S": "الجناح S",
    "BLOC-SNV": "الجناح SNV",
    "BLOC-CENTRAL": "القطب المركزي",
    LAB: "المخابر وقاعات الإعلام الآلي",
  },
};

export function spaceTypeLabel(type: string, lang: Lang): string {
  return SPACE_TYPE_LABELS[lang][type] ?? type;
}

export function buildingLabel(code: string, lang: Lang): string {
  return BUILDING_LABELS[lang][code] ?? code;
}

export function floorLabel(floor: number, lang: Lang): string {
  if (lang === "ar") {
    return floor === 0 ? "الطابق الأرضي" : `الطابق ${floor}`;
  }
  if (floor === 0) return "Ground Floor";
  if (floor === 1) return "1st Floor";
  if (floor === 2) return "2nd Floor";
  return `${floor}th Floor`;
}
