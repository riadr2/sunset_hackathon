import { Capacitor } from "@capacitor/core";
import { startAuthentication } from "@simplewebauthn/browser";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Eye, EyeOff, Fingerprint, Lock, Smartphone, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { api } from "@/shared/lib/api-client";
import { QRCodeView } from "@/shared/ui/qrcode";
import { useSession } from "@/stores/session";

type AuthMode = "identity" | "passkey" | "qr";

const COPY = {
  fr: {
    uniName: "Université Badji Mokhtar – Annaba",
    campusTag: "Pôle Universitaire Sidi Amar · 1975",
    heroTitle: "Espaces Sidi Amar",
    heroSubtitle: "Réservation de salles, disponibilités & maintenance du patrimoine.",
    heroBody:
      "Consultez l'occupation en temps réel des amphithéâtres, salles de TD/TP et laboratoires, réservez sans conflit selon les priorités et suivez les interventions de maintenance.",
    faculties: [
      { id: "01", name: "Faculté de Technologie", desc: "Informatique, Électronique, Mécanique & Génie Civil" },
      { id: "02", name: "Faculté des Sciences", desc: "Mathématiques, Physique, Chimie & Biologie" },
      { id: "03", name: "Sciences de la Terre", desc: "Géologie, Mines, Architecture & Aménagement" },
      { id: "04", name: "Services Centraux & Rectorat", desc: "Bibliothèque Centrale, Incubateur & Amphithéâtres" },
    ],
    cardTitle: "Connexion",
    twoFaTitle: "Double authentification",
    twoFaSub: "Entrez le code à 6 chiffres de votre application ou e-mail.",
    tabEmail: "E-mail",
    tabPasskey: "Passkey",
    tabQr: "QR Mobile",
    emailLabel: "E-mail universitaire",
    passwordLabel: "Mot de passe",
    capsOn: "Verr. Maj activé",
    signInBtn: "Se connecter",
    signingIn: "Connexion...",
    passkeyDesc: "Connectez-vous instantanément avec Touch ID ou votre clé d'accès sans mot de passe.",
    passkeyBtn: "Connexion par Passkey",
    passkeyWait: "En attente de validation biométrique...",
    qrDesc: "Scannez avec votre téléphone pour déverrouiller cette session.",
    qrWait: "En attente de scan",
    qrScanned: "Scanné — confirmez sur votre téléphone",
    qrApproved: "Approuvé — ouverture...",
    qrExpired: "Code QR expiré",
    qrSim: "Ouvrir sur mobile",
    codeLabel: "Code de vérification (6 chiffres)",
    sendEmailCode: "Envoyer par e-mail",
    sending: "Envoi...",
    useRecovery: "Code de secours",
    backToCode: "Retour au code à 6 chiffres",
    backupLabel: "Code de secours unique",
    verifyBtn: "Vérifier",
    switchAccount: "Changer de compte",
    outboxHint: "Code e-mail :",
    locked: "Trop de tentatives. Patientez",
    demoLink: "Comptes de démo",
    demoTitle: "Comptes de Démo",
    demoSub: "Sélectionnez un profil · Mot de passe : sunset-demo",
    close: "Fermer",
  },
  en: {
    uniName: "Badji Mokhtar – Annaba University",
    campusTag: "Sidi Amar Campus · Est. 1975",
    heroTitle: "Sidi Amar Spaces",
    heroSubtitle: "Classroom scheduling, availability & campus facilities.",
    heroBody:
      "Check live availability across lecture halls, TD rooms, and labs, reserve spaces without conflicts, and follow facility maintenance across the Sidi Amar pole.",
    faculties: [
      { id: "01", name: "Faculty of Technology", desc: "Computer Science, Electronics, Mechanics & Civil" },
      { id: "02", name: "Faculty of Sciences", desc: "Mathematics, Physics, Chemistry & Biology" },
      { id: "03", name: "Faculty of Earth Sciences", desc: "Geology, Mining & Territory Planning" },
      { id: "04", name: "Central Campus & Rectorate", desc: "Central Library, Incubator & Common Halls" },
    ],
    cardTitle: "Sign in",
    twoFaTitle: "Two-step verification",
    twoFaSub: "Enter the 6-digit code from your authenticator app or email.",
    tabEmail: "Email",
    tabPasskey: "Passkey",
    tabQr: "Mobile QR",
    emailLabel: "University email",
    passwordLabel: "Password",
    capsOn: "Caps Lock is on",
    signInBtn: "Sign in",
    signingIn: "Signing in...",
    passkeyDesc: "Sign in instantly with Touch ID or your device passkey—no password required.",
    passkeyBtn: "Sign in with Passkey",
    passkeyWait: "Waiting for device verification...",
    qrDesc: "Scan with your phone camera to unlock this desktop session.",
    qrWait: "Waiting for scan",
    qrScanned: "Scanned — confirm on your phone",
    qrApproved: "Approved — opening workspace...",
    qrExpired: "QR code expired",
    qrSim: "Open on mobile browser",
    codeLabel: "6-digit verification code",
    sendEmailCode: "Send code to email",
    sending: "Sending...",
    useRecovery: "Use backup code",
    backToCode: "Back to 6-digit code",
    backupLabel: "One-time backup code",
    verifyBtn: "Verify",
    switchAccount: "Use a different account",
    outboxHint: "Email code:",
    locked: "Too many failed attempts. Wait",
    demoLink: "Demo accounts",
    demoTitle: "Demo Accounts",
    demoSub: "Select any role to test · Password: sunset-demo",
    close: "Close",
  },
  ar: {
    uniName: "جامعة باجي مختار – عنابة",
    campusTag: "القطب الجامعي سيدي عمار · تأسست 1975",
    heroTitle: "فضاءات سيدي عمار",
    heroSubtitle: "تسيير القاعات، الجداول الزمنية وصيانة المرافق الجامعية.",
    heroBody:
      "تحقق من توفر المدرجات وقاعات الأعمال الموجهة والمخابر لحظياً، احجز القاعات دون تعارض، وتابع طلبات الصيانة عبر جميع كليات القطب الجامعي سيدي عمار.",
    faculties: [
      { id: "01", name: "كلية التكنولوجيا", desc: "الإعلام الآلي، الإلكترونيك، الميكانيك والهندسة المدنية" },
      { id: "02", name: "كلية العلوم", desc: "الرياضيات، الفيزياء، الكيمياء والبيولوجيا" },
      { id: "03", name: "كلية علوم الأرض", desc: "الجيولوجيا، هندسة المناجم والتهيئة العمرانية" },
      { id: "04", name: "القطب المركزي ورئاسة الجامعة", desc: "المكتبة المركزية، الحاضنة والمدرجات المشتركة" },
    ],
    cardTitle: "تسجيل الدخول",
    twoFaTitle: "التحقق بخطوتين",
    twoFaSub: "أدخل الرمز المكون من 6 أرقام من تطبيق المصادقة أو البريد الإلكتروني.",
    tabEmail: "البريد الجامعي",
    tabPasskey: "مفتاح المرور",
    tabQr: "رمز QR",
    emailLabel: "البريد الإلكتروني",
    passwordLabel: "كلمة المرور",
    capsOn: "زر الأحرف الكبيرة مفعل",
    signInBtn: "دخول",
    signingIn: "جاري التحقق...",
    passkeyDesc: "سجل الدخول فوراً عبر البصمة أو مفتاح المرور المحفوظ على جهازك دون كلمة مرور.",
    passkeyBtn: "الدخول عبر البصمة / مفتاح المرور",
    passkeyWait: "بانتظار التحقق من الجهاز...",
    qrDesc: "امسح الرمز بهاتفك لفتح هذه الجلسة مباشرة.",
    qrWait: "بانتظار المسح",
    qrScanned: "تم المسح — أكد الدخول من هاتفك",
    qrApproved: "تمت الموافقة — جاري الفتح...",
    qrExpired: "انتهت صلاحية الرمز",
    qrSim: "فتح في متصفح الهاتف",
    codeLabel: "رمز التحقق (6 أرقام)",
    sendEmailCode: "إرسال الرمز إلى البريد",
    sending: "جاري الإرسال...",
    useRecovery: "استخدام رمز احتياطي",
    backToCode: "العودة إلى رمز 6 أرقام",
    backupLabel: "رمز الاسترداد لمرة واحدة",
    verifyBtn: "تأكيد",
    switchAccount: "استخدام حساب آخر",
    outboxHint: "الرمز المرسل:",
    locked: "محاولات خاطئة كثيرة. انتظر",
    demoLink: "حسابات التجربة",
    demoTitle: "حسابات التجربة",
    demoSub: "اختر أي دور للتجربة · كلمة المرور: sunset-demo",
    close: "إغلاق",
  },
} as const;

export default function LoginPage() {
  const navigate = useNavigate();
  const { lang, setLang, setAuth } = useSession();
  const t = COPY[lang];

  const [mode, setMode] = useState<AuthMode>("identity");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [discovered, setDiscovered] = useState<any>(null);
  const [lockCountdown, setLockCountdown] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [logoError, setLogoError] = useState(false);

  const [twoFaChallenge, setTwoFaChallenge] = useState<{
    token: string;
    name: string;
    role: string;
    login: string;
  } | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [totpProgress, setTotpProgress] = useState(0);
  const [emailOtpHint, setEmailOtpHint] = useState("");
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyStep, setPasskeyStep] = useState("");

  const [qrSession, setQrSession] = useState<{ session_id: string; expires_at: string } | null>(null);
  const [qrStatus, setQrStatus] = useState<"pending" | "scanned" | "approved" | "expired">("pending");
  const [qrRemain, setQrRemain] = useState(120);

  const [juryOpen, setJuryOpen] = useState(false);
  const [authStage, setAuthStage] = useState<"idle" | "welcoming" | "leaving">("idle");
  const [welcomeInfo, setWelcomeInfo] = useState<{ name: string; role: string } | null>(null);

  const { data: demoUsers } = useQuery({
    queryKey: ["demo-users"],
    queryFn: () => api.demoUsers(),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        setJuryOpen((v) => !v);
      }
      if (e.key === "Escape") setJuryOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!twoFaChallenge) return;
    const update = () => {
      const sec = Math.floor(Date.now() / 1000) % 30;
      setTotpProgress(((30 - sec) / 30) * 100);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [twoFaChallenge]);

  useEffect(() => {
    if (lockCountdown <= 0) return;
    const id = window.setTimeout(() => setLockCountdown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [lockCountdown]);

  useEffect(() => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes("@")) {
      setDiscovered(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .discover(trimmed)
        .then((res) => {
          setDiscovered(res.found ? res : null);
          if (res.locked_seconds > 0) setLockCountdown(res.locked_seconds);
        })
        .catch(() => {});
    }, 200);
    return () => window.clearTimeout(timer);
  }, [email]);

  useEffect(() => {
    if (mode !== "qr") return;
    let closed = false;
    let es: EventSource | null = null;
    let timer: number | undefined;

    api
      .qrInit()
      .then((s) => {
        if (closed) return;
        setQrSession(s);
        setQrStatus("pending");
        setQrRemain(120);

        timer = window.setInterval(() => {
          const left = Math.max(0, Math.round((new Date(s.expires_at).getTime() - Date.now()) / 1000));
          setQrRemain(left);
          if (left === 0) setQrStatus("expired");
        }, 1000);

        es = new EventSource(`/api/v1/auth/qr/${s.session_id}/stream`);
        es.onmessage = (m) => {
          try {
            const ev = JSON.parse(m.data);
            if (ev.status === "scanned") setQrStatus("scanned");
            if (ev.status === "expired") setQrStatus("expired");
            if (ev.status === "approved" && ev.token) {
              setQrStatus("approved");
              setAuth(ev.token, {
                login: ev.login,
                role: ev.role,
                name: ev.name,
                department: ev.department,
              });
              toast.success(`${ev.name}`);
              window.setTimeout(() => navigate("/", { replace: true, viewTransition: true }), 350);
            }
          } catch {
            // ignore
          }
        };
      })
      .catch(() => {});

    return () => {
      closed = true;
      clearInterval(timer);
      es?.close();
    };
  }, [mode, navigate, setAuth]);

  const finishAuth = (res: any) => {
    setWelcomeInfo({ name: res.name, role: res.role });
    setAuthStage("welcoming");
    window.setTimeout(() => {
      setAuthStage("leaving");
    }, 850);
    window.setTimeout(() => {
      setAuth(res.token, {
        login: res.login,
        role: res.role,
        name: res.name,
        department: res.department,
      });
      navigate("/", { replace: true });
    }, 1200);
  };

  const loginMut = useMutation({
    mutationFn: ({ loginStr, pw }: { loginStr: string; pw: string }) => api.login(loginStr, pw),
    onSuccess: (res) => {
      setErrorMsg("");
      if (res.status === "2fa_required") {
        setTwoFaChallenge({
          token: res.challenge_token,
          name: res.name,
          role: res.role,
          login: res.login,
        });
        setOtpDigits(["", "", "", "", "", ""]);
        setTimeout(() => otpRefs.current[0]?.focus(), 80);
        return;
      }
      finishAuth(res);
    },
    onError: (err: any) => {
      if (err.status === 429) {
        const secs = err.detail?.retry_after_seconds || 30;
        setLockCountdown(secs);
        setErrorMsg(`${t.locked} ${secs}s`);
      } else {
        setErrorMsg(lang === "ar" ? "بيانات الدخول غير صحيحة." : "Invalid email or password.");
      }
    },
  });

  const verify2faMut = useMutation({
    mutationFn: (code: string) => api.verify2fa(twoFaChallenge!.token, code),
    onSuccess: (res) => finishAuth(res),
    onError: (err: any) => {
      if (err.status === 429) setLockCountdown(err.detail?.retry_after_seconds || 30);
      setErrorMsg(lang === "ar" ? "رمز التحقق غير صحيح أو منتهي الصلاحية." : "Invalid or expired verification code.");
    },
  });

  const emailOtpMut = useMutation({
    mutationFn: () => api.send2faEmailOtp(twoFaChallenge!.token),
    onSuccess: (res) => {
      setEmailOtpHint(res.dev_outbox_hint || "");
      toast.success(lang === "ar" ? "تم إرسال الرمز" : "Verification code sent");
    },
  });

  const runPasskeyAuth = async (targetLogin = "") => {
    setErrorMsg("");
    setPasskeyBusy(true);
    setPasskeyStep(t.passkeyWait);
    try {
      const begin = await api.webauthnLoginBegin(targetLogin);
      const assertion = await startAuthentication({ optionsJSON: begin.options });
      const res = await api.webauthnLoginComplete(begin.challenge_id, assertion);
      finishAuth(res);
    } catch {
      setErrorMsg(
        lang === "ar"
          ? "لم يتم العثور على مفتاح مرور لهذا الحساب أو تم إلغاء العملية."
          : "No passkey found on this device or verification was cancelled."
      );
      setPasskeyStep("");
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((c, idx) => (next[idx] = c));
      setOtpDigits(next);
      const joined = next.join("");
      if (joined.length === 6) verify2faMut.mutate(joined);
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) otpRefs.current[index + 1]?.focus();
    const joined = next.join("");
    if (joined.length === 6) verify2faMut.mutate(joined);
  };

  const qrApproveUrl = qrSession ? `${window.location.origin}/auth/qr/${qrSession.session_id}` : "";

  return (
    <div className="relative z-10 flex min-h-dvh flex-col justify-between overflow-hidden text-white">

      {/* ================= TOP HEADER BAR ================= */}
      <header className="relative z-10 border-b border-white/15 bg-white/[0.04] backdrop-blur-xl backdrop-saturate-150 pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            {!logoError && (
              <img
                src="/ubma/logo.png"
                alt="UBMA Crest"
                onError={() => setLogoError(true)}
                className="size-10 rounded-full bg-white p-0.5 object-contain shadow-sm"
              />
            )}
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-white">{t.uniName}</span>
              <span className="block font-mono text-[11px] text-teal-200/80">{t.campusTag}</span>
            </div>
          </div>

          <div className="flex items-center rounded-full border border-white/20 bg-white/10 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLang("fr")}
              className={`rounded-full px-3 py-1 transition-colors ${
                lang === "fr" ? "bg-white text-[#052933]" : "text-white/80 hover:text-white"
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-3 py-1 transition-colors ${
                lang === "en" ? "bg-white text-[#052933]" : "text-white/80 hover:text-white"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("ar")}
              className={`rounded-full px-3 py-1 transition-colors ${
                lang === "ar" ? "bg-white text-[#052933]" : "text-white/80 hover:text-white"
              }`}
            >
              العربية
            </button>
          </div>
        </div>
      </header>

      {/* ================= MAIN UNIFIED COMPOSITION ================= */}
      <main className={`relative z-10 mx-auto my-auto grid w-full max-w-6xl items-center gap-4 px-4 py-2 sm:px-8 sm:py-10 lg:gap-12 lg:grid-cols-12 justify-center transition-all duration-300 ease-out ${
        authStage === "leaving" ? "opacity-0 scale-[0.97] blur-[3px]" : "opacity-100 scale-100"
      }`}>
        {/* HERO STORY + SIDI AMAR 4-FACULTIES INDEX (6 cols) */}
        <div className="order-2 lg:order-1 hidden lg:block lg:col-span-6 space-y-8">
          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-[-0.03em] text-white">
              {t.heroTitle}
            </h1>
            <p className="text-lg sm:text-xl font-medium text-teal-100 leading-snug">
              {t.heroSubtitle}
            </p>
            <p className="max-w-lg text-sm leading-relaxed text-teal-50/85">
              {t.heroBody}
            </p>
          </div>

          <div className="grid max-w-lg grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 border-t border-white/15 pt-6">
            {t.faculties.map((f) => (
              <div key={f.id} className="flex items-baseline gap-3">
                <span className="font-mono text-[11px] font-semibold text-teal-300">{f.id}</span>
                <div>
                  <p className="text-sm font-semibold text-white">{f.name}</p>
                  <p className="text-xs text-teal-100/75 leading-snug">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* INTEGRATED DARK-TEAL GLASS AUTH CONTAINER (6 cols) */}
        <div className="order-1 lg:order-2 lg:col-span-6 flex flex-col items-center lg:items-end justify-center gap-4">
          <div data-mobile-brand className="text-center lg:hidden space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-white">{t.heroTitle}</h1>
            <p className="text-xs text-teal-100/80">{t.heroSubtitle}</p>
          </div>
          <div className="w-full max-w-[400px] rounded-2xl border border-white/20 bg-[#0B5B68]/26 p-7 sm:p-8 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_24px_64px_rgba(2,20,26,0.45)] backdrop-blur-2xl backdrop-saturate-150">
            {authStage !== "idle" && welcomeInfo ? (
              <div className="animate-auth-enter flex min-h-[360px] flex-col items-center justify-center text-center space-y-5">
                <div className="relative flex size-16 items-center justify-center rounded-full border border-white/25 bg-white/10">
                  <span className="font-mono text-base font-bold text-white">{welcomeInfo.role}</span>
                  <span className="absolute -inset-1 rounded-full border-2 border-transparent border-t-teal-300 animate-spin" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-lg font-semibold text-white">{welcomeInfo.name}</p>
                  <p className="text-xs text-teal-100/75">
                    {lang === "ar" ? "جاري تحضير مساحة العمل..." : "Preparing your workspace..."}
                  </p>
                </div>
              </div>
            ) : (
            <>
            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-white">
                {twoFaChallenge ? t.twoFaTitle : t.cardTitle}
              </h2>
              {twoFaChallenge && (
                <p className="mt-1 text-xs text-teal-100/75">{t.twoFaSub}</p>
              )}
            </div>

            {!twoFaChallenge && (
              <div className="relative mb-6 grid grid-cols-3 border-b border-white/15 text-[13px]">
                {(
                  [
                    ["identity", t.tabEmail],
                    ["passkey", t.tabPasskey],
                    ["qr", t.tabQr],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      setErrorMsg("");
                    }}
                    className={`pb-2.5 text-center font-medium transition-colors duration-200 ${
                      mode === m ? "text-white" : "text-teal-200/60 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-0 start-0 h-0.5 w-1/3 bg-teal-300 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  style={{
                    transform: `translateX(${
                      (lang === "ar" ? -1 : 1) *
                      (["identity", "passkey", "qr"].indexOf(mode) * 100)
                    }%)`,
                  }}
                />
              </div>
            )}

            <div className="min-h-[296px] flex flex-col justify-center transition-all duration-300">
              {(errorMsg || lockCountdown > 0) && (
                <div className="mb-4 border-s-2 border-red-400 bg-red-950/50 px-3.5 py-2 text-xs text-red-200">
                  {lockCountdown > 0 ? `${t.locked} ${lockCountdown}s` : errorMsg}
                </div>
              )}

              <div key={twoFaChallenge ? "2fa" : mode} className="animate-auth-enter">
              {twoFaChallenge ? (
              <div className="space-y-5">
                {!recoveryMode ? (
                  <>
                    <div>
                      <label className="mb-2 block text-xs text-teal-100/80">{t.codeLabel}</label>
                      <div className="grid grid-cols-6 gap-2" dir="ltr">
                        {otpDigits.map((digit, i) => (
                          <input
                            key={i}
                            ref={(el) => {
                              otpRefs.current[i] = el;
                            }}
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={digit}
                            onChange={(e) => handleOtpChange(i, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Backspace" && !otpDigits[i] && i > 0) {
                                otpRefs.current[i - 1]?.focus();
                              }
                            }}
                            className="h-12 rounded-lg border border-white/20 bg-white/[0.08] backdrop-blur-md text-center font-mono text-lg font-semibold text-white transition-colors focus:border-teal-300 focus:outline-none"
                          />
                        ))}
                      </div>
                      <div className="mt-2 h-0.5 w-full bg-white/10">
                        <div
                          className="h-full bg-teal-300 transition-all duration-500"
                          style={{ width: `${totpProgress}%` }}
                        />
                      </div>
                    </div>

                    {emailOtpHint && (
                      <p className="font-mono text-xs text-teal-100">
                        {t.outboxHint} <strong className="text-teal-300">{emailOtpHint}</strong>
                      </p>
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => emailOtpMut.mutate()}
                        disabled={emailOtpMut.isPending}
                        className="font-medium text-teal-200 underline underline-offset-4 hover:text-white"
                      >
                        {emailOtpMut.isPending ? t.sending : t.sendEmailCode}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecoveryMode(true)}
                        className="text-teal-200/70 hover:text-white"
                      >
                        {t.useRecovery}
                      </button>
                    </div>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      verify2faMut.mutate(recoveryCode);
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="mb-1.5 block text-xs text-teal-100/80">{t.backupLabel}</label>
                      <input
                        
                        required
                        dir="ltr"
                        value={recoveryCode}
                        onChange={(e) => setRecoveryCode(e.target.value)}
                        placeholder="SUNSET-R13-0001"
                        className="w-full rounded-lg border border-white/20 bg-white/[0.08] backdrop-blur-md px-3.5 py-2.5 font-mono text-sm uppercase text-white focus:border-teal-300 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setRecoveryMode(false)}
                        className="text-xs text-teal-200/70 hover:text-white"
                      >
                        {t.backToCode}
                      </button>
                      <button
                        type="submit"
                        disabled={verify2faMut.isPending}
                        className="rounded-lg bg-white px-5 py-2 text-xs font-semibold text-[#041D24] hover:bg-teal-50"
                      >
                        {t.verifyBtn}
                      </button>
                    </div>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setTwoFaChallenge(null);
                    setEmailOtpHint("");
                    setErrorMsg("");
                  }}
                  className="text-xs text-teal-200/60 hover:text-white"
                >
                  {t.switchAccount}
                </button>
              </div>
            ) : mode === "identity" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (lockCountdown > 0) return;
                  loginMut.mutate({ loginStr: email, pw: password });
                }}
                className="space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-teal-100/85">{t.emailLabel}</label>
                  <input
                    type="email"
                    required
                    
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@univ-annaba.dz"
                    className="w-full rounded-lg border border-white/20 bg-white/[0.08] backdrop-blur-md px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 transition-colors focus:border-teal-300 focus:outline-none"
                  />

                  {discovered && (
                    <div className="mt-2 flex items-center justify-between text-xs text-teal-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="size-3.5 text-emerald-400" />
                        <span>{discovered.name}</span>
                      </span>
                      {discovered.has_passkey && (
                        <button
                          type="button"
                          onClick={() => runPasskeyAuth(discovered.login)}
                          className="font-medium text-teal-300 underline underline-offset-4"
                        >
                          Touch ID
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-teal-100/85">{t.passwordLabel}</label>
                    {capsLock && <span className="text-[11px] text-amber-300">{t.capsOn}</span>}
                  </div>
                  <div className="relative">
                    <input
                      type={showPw ? "text" : "password"}
                      required
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                      placeholder="••••••••••••"
                      className="w-full rounded-lg border border-white/20 bg-white/[0.08] backdrop-blur-md px-3.5 py-2.5 pe-10 text-sm text-white placeholder:text-white/35 transition-colors focus:border-teal-300 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-white/45 hover:text-white"
                      aria-label="Toggle password visibility"
                    >
                      {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loginMut.isPending || lockCountdown > 0}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-white py-2.5 text-sm font-semibold text-[#041D24] transition-colors hover:bg-teal-50 disabled:opacity-40"
                >
                  <Lock className="size-3.5" />
                  <span>{loginMut.isPending ? t.signingIn : t.signInBtn}</span>
                  <ArrowRight className="size-4" />
                </button>
              </form>
            ) : mode === "passkey" ? (
              <div className="space-y-5">
                <p className="text-sm text-teal-50/80 leading-relaxed">{t.passkeyDesc}</p>

                <button
                  type="button"
                  disabled={passkeyBusy}
                  onClick={() => runPasskeyAuth(email)}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-white py-2.5 text-sm font-semibold text-[#041D24] transition-colors hover:bg-teal-50 disabled:opacity-50"
                >
                  <Fingerprint className="size-4" />
                  <span>{passkeyBusy ? t.passkeyWait : t.passkeyBtn}</span>
                </button>

                {passkeyStep && <p className="text-xs text-teal-200/80">{passkeyStep}</p>}
              </div>
            ) : (
              <div className="flex flex-col items-center text-center space-y-4">
                <div className="rounded-xl bg-white p-3 shadow-lg">
                  {qrApproveUrl ? (
                    <QRCodeView value={qrApproveUrl} size={170} />
                  ) : (
                    <div className="size-40 animate-pulse bg-slate-200" />
                  )}
                </div>

                <p className="text-xs text-teal-100/80">{t.qrDesc}</p>

                <div className="flex w-full items-center justify-between border-t border-white/10 pt-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono text-teal-200">
                    <Smartphone className="size-3.5" />
                    {qrStatus === "scanned"
                      ? t.qrScanned
                      : qrStatus === "approved"
                      ? t.qrApproved
                      : qrStatus === "expired"
                      ? t.qrExpired
                      : `${t.qrWait} · ${qrRemain}s`}
                  </span>
                  {qrApproveUrl && (
                    <button
                      type="button"
                      onClick={() => window.open(qrApproveUrl, "_blank", "width=400,height=720")}
                      className="font-medium text-teal-300 hover:underline"
                    >
                      {t.qrSim}
                    </button>
                  )}
                </div>
              </div>
            )}
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end border-t border-white/10 pt-3 text-xs">{Capacitor.isNativePlatform() && (
                <button
                  type="button"
                  onClick={() => {
                    const cur = localStorage.getItem("ubma_api_origin") || "http://172.20.10.3:8000";
                    const next = window.prompt("Backend Server URL:", cur);
                    if (next && next.trim()) {
                      localStorage.setItem("ubma_api_origin", next.trim());
                      window.location.reload();
                    }
                  }}
                  className="font-mono text-[10px] text-amber-200 underline underline-offset-2"
                >
                  {(demoUsers && demoUsers.length > 0) ? "API OK ✓" : "API Offline · Set IP"}
                </button>
              )}
            </div>
            </>
            )}
          </div>
        </div>
      </main>

      {/* Quiet Bottom Footer with Hidden Demo Accounts Trigger */}
      <footer className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] sm:px-8 text-xs text-teal-100/50">
        <button
          type="button"
          onClick={() => setJuryOpen((v) => !v)}
          className="hover:text-white transition-colors"
        >
          {t.demoLink} <span className="font-mono text-[11px] opacity-60 ms-1">⌘.</span>
        </button>
        <div className="flex items-center gap-2">
          {Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) && (
            <button
              type="button"
              onClick={() => {
                const cur = localStorage.getItem("ubma_api_origin") || "http://172.20.10.3:8000";
                const next = window.prompt("API Server URL:", cur);
                if (next && next.trim()) {
                  localStorage.setItem("ubma_api_origin", next.trim());
                  window.location.reload();
                }
              }}
              className="rounded border border-white/20 px-2 py-0.5 font-mono text-[10px] text-teal-200 hover:bg-white/10"
            >
              API IP
            </button>
          )}
          <span className="font-mono text-[11px]">univ-annaba.dz</span>
        </div>
      </footer>

      {/* ================= DEMO ACCOUNTS MODAL ================= */}
      {juryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setJuryOpen(false)}
        >
          <div
            className="animate-auth-enter flex flex-col w-full max-w-md max-h-[82dvh] rounded-3xl border border-white/25 bg-[#08202A]/95 text-white shadow-2xl backdrop-blur-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sticky Header with Large X Touch Target */}
            <div className="flex items-center justify-between border-b border-white/15 px-5 py-4 shrink-0">
              <div>
                <h2 className="text-base font-bold text-white">{t.demoTitle}</h2>
                <p className="text-xs text-teal-200/80">{t.demoSub}</p>
              </div>
              <button
                type="button"
                onClick={() => setJuryOpen(false)}
                className="flex size-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 active:scale-95 transition-all"
                aria-label={t.close}
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Scrollable Account List */}
            <div className="flex-1 overflow-y-auto divide-y divide-white/10 px-3 py-2 overscroll-contain">
              {(demoUsers || []).map((u) => (
                <button
                  key={u.login}
                  type="button"
                  onClick={() => {
                    setJuryOpen(false);
                    setMode("identity");
                    setEmail(u.login);
                    setPassword("sunset-demo");
                    loginMut.mutate({ loginStr: u.login, pw: "sunset-demo" });
                  }}
                  className="flex w-full items-center justify-between py-2.5 px-3 text-start rounded-xl hover:bg-white/[0.08] active:bg-white/15 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-teal-300/40 bg-teal-400/20 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-200">
                        {u.role}
                      </span>
                      <span className="text-xs font-semibold text-white">{u.name}</span>
                      {u.totp_enabled && (
                        <span className="rounded border border-amber-300/30 bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                          2FA
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-teal-100/60">{u.login}</p>
                  </div>
                  <ArrowRight className="size-4 text-teal-200/70" />
                </button>
              ))}
            </div>

            {/* Bottom Exit Button */}
            <div className="border-t border-white/15 p-3 shrink-0">
              <button
                type="button"
                onClick={() => setJuryOpen(false)}
                className="w-full rounded-xl bg-white/15 py-2.5 text-xs font-semibold text-white hover:bg-white/25 active:scale-98 transition-all"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}