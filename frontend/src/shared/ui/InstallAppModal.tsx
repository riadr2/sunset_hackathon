import { Download, Share, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "@/stores/session";

export function InstallAppModal({
  open,
  onClose,
  deferredPrompt,
}: {
  open: boolean;
  onClose: () => void;
  deferredPrompt: any;
}) {
  const lang = useSession((s) => s.lang);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        onClose();
      }
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 text-white"
      onClick={onClose}
    >
      <div
        className="animate-auth-enter w-full max-w-sm rounded-3xl border border-white/25 bg-[#0C1520]/90 p-6 shadow-2xl backdrop-blur-2xl space-y-5 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div className="flex items-center gap-2">
            <Smartphone className="size-5 text-teal-200" />
            <h3 className="font-semibold text-sm">
              {lang === "ar" ? "تثبيت التطبيق على الهاتف" : lang === "fr" ? "Installer l'application" : "Install Mobile App"}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-white/60 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-col items-center space-y-3">
          <img src="/icon-192.png" alt="UBMA App" className="size-20 rounded-2xl border-2 border-teal-300 shadow-lg object-cover" />
          <div>
            <p className="font-bold text-base text-white">UBMA Espaces</p>
            <p className="font-mono text-[11px] text-teal-200">iOS & Android PWA · UBMA Sidi Amar</p>
          </div>
        </div>

        {isIOS ? (
          <div className="rounded-2xl border border-white/20 bg-white/[0.08] p-4 text-xs text-start space-y-2.5">
            <p className="font-semibold text-teal-200">
              {lang === "ar" ? "خطوات التثبيت على iPhone (Safari):" : lang === "fr" ? "Installation sur iPhone (Safari) :" : "Install on iPhone (Safari):"}
            </p>
            <ol className="list-decimal ps-4 space-y-1.5 text-white/85">
              <li>
                {lang === "ar" ? "اضغط على زر المشاركة" : lang === "fr" ? "Appuyez sur le bouton Partager" : "Tap the Share button"} <Share className="inline size-3.5 mx-1" />
              </li>
              <li>
                {lang === "ar" ? "اختر 'إضافة إلى الشاشة الرئيسية'" : lang === "fr" ? "Sélectionnez 'Sur l'écran d'accueil'" : "Select 'Add to Home Screen'"} <strong>⊞</strong>
              </li>
              <li>
                {lang === "ar" ? "اضغط 'إضافة' في الزاوية العلوية" : lang === "fr" ? "Touchez 'Ajouter' en haut à droite" : "Tap 'Add' in the top right"}
              </li>
            </ol>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-white/80">
              {lang === "ar"
                ? "يعمل التطبيق بشكل مستقل وبملء الشاشة على هواتف Android و iPhone دون الحاجة لمتجر التطبيقات."
                : lang === "fr"
                ? "L'application s'exécute en plein écran comme une application native, avec accès caméra et notifications."
                : "Runs in full screen standalone mode with camera QR scanning, instant alerts, and smooth touch gestures."}
            </p>
            {deferredPrompt ? (
              <button
                type="button"
                onClick={handleInstallClick}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-bold text-[#0B141A] hover:bg-slate-200 shadow-md"
              >
                <Download className="size-4" />
                <span>{lang === "ar" ? "تثبيت الآن على الجهاز" : lang === "fr" ? "Installer maintenant" : "Install Now"}</span>
              </button>
            ) : (
              <p className="text-[11px] text-teal-200/80 font-mono">
                {lang === "fr" ? "Menu navigateur ⋮ → Installer l'application" : "Browser menu ⋮ → Install App"}
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl border border-white/20 py-2 text-xs font-medium text-white/70 hover:bg-white/10"
        >
          {lang === "fr" ? "Fermer" : "Close"}
        </button>
      </div>
    </div>
  );
}
