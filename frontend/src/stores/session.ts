import { create } from "zustand";
import type { RoleCode } from "@/shared/types/api";
import type { Lang } from "@/shared/lib/i18n";

export interface AuthUser {
  login: string;
  role: RoleCode;
  name: string;
  department: string;
}

const STORAGE_KEY = "ubma_spaces_auth_v1";

function loadInitial(): { token: string | null; user: AuthUser | null } {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw);
    if (parsed?.token && parsed?.user?.role) return parsed;
  } catch {
    // ignore
  }
  return { token: null, user: null };
}

interface SessionStore {
  token: string | null;
  user: AuthUser | null;
  lang: Lang;
  setAuth: (token: string, user: AuthUser) => void;
  logout: () => void;
  setLang: (lang: Lang) => void;
}

const initial = loadInitial();
if (typeof document !== "undefined") { document.documentElement.lang = "fr"; document.documentElement.dir = "ltr"; }

export const useSession = create<SessionStore>((set) => ({
  token: initial.token,
  user: initial.user,
  lang: "fr",
  setAuth: (token, user) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
    } catch {
      // ignore
    }
    set({ token, user });
  },
  logout: () => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    set({ token: null, user: null });
  },
  setLang: (lang) => {
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.classList.add("no-lang-transitions");
      root.dir = lang === "ar" ? "rtl" : "ltr";
      root.lang = lang;
      // Re-enable smooth transitions once the DOM layout has settled
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          root.classList.remove("no-lang-transitions");
        });
      });
    }
    set({ lang });
  },
}));