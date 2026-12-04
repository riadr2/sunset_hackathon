import { tr } from "@/shared/lib/i18n";
import { useSession } from "@/stores/session";

export function WorkspaceStub({ titleKey, descKey }: { titleKey: string; descKey: string }) {
  const lang = useSession((s) => s.lang);

  return (
    <div className="rounded-2xl border border-white/25 bg-white/[0.15] p-8 sm:p-12 shadow-[inset_0_1px_1px_rgba(255,255,255,0.38),0_20px_50px_rgba(0,0,0,0.22)] backdrop-blur-2xl backdrop-saturate-150">
      <div className="max-w-xl space-y-3">
        <p className="font-mono text-[11px] uppercase tracking-wider text-white/65">
          {tr(lang, "stubReady")}
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
          {tr(lang, titleKey)}
        </h1>
        <p className="text-sm text-white/85 leading-relaxed">
          {tr(lang, descKey)}
        </p>
      </div>
    </div>
  );
}
