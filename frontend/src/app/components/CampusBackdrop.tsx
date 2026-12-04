import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export function CampusBackdrop() {
  const { pathname } = useLocation();
  const isAuth = pathname === "/login" || pathname.startsWith("/auth/qr");

  useEffect(() => {
    document.documentElement.style.backgroundColor = isAuth ? "#052933" : "#060B13";
  }, [isAuth]);

  return (
    <div
      className="pointer-events-none fixed -inset-16 z-0 overflow-hidden bg-[#0F171E]"
      style={{ viewTransitionName: "persistent-backdrop" }}
    >
      {/* Layer A: Login Iconic 1975 Campus Monument + Teal Network */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isAuth ? "opacity-100" : "opacity-0"
        }`}
      >
        <img
          src="/ubma/campus.jpg"
          alt=""
          aria-hidden
          className="h-full w-full object-cover object-[50%_42%] opacity-55 brightness-90 saturate-105 scale-[1.04]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(115deg, rgba(3,34,42,0.84) 0%, rgba(7,74,84,0.52) 52%, rgba(4,38,48,0.82) 100%)",
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-[0.20]"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden
        >
          <g stroke="#5EEAD4" strokeWidth="0.8" fill="none">
            <path d="M-40 160 L220 90 L460 220 L740 120 L1020 260 L1480 140" />
            <path d="M-20 420 L190 310 L420 470 L680 340 L980 510 L1490 390" />
            <path d="M40 720 L310 590 L560 760 L860 610 L1180 740 L1460 640" />
            <path d="M220 90 L190 310 L310 590" />
            <path d="M460 220 L420 470 L560 760" />
            <path d="M740 120 L680 340 L860 610" />
            <path d="M1020 260 L980 510 L1180 740" />
          </g>
          <g fill="#99F6E4">
            <circle cx="220" cy="90" r="2.5" />
            <circle cx="460" cy="220" r="2.5" />
            <circle cx="740" cy="120" r="2.5" />
            <circle cx="1020" cy="260" r="2.5" />
            <circle cx="190" cy="310" r="2.5" />
            <circle cx="420" cy="470" r="2.5" />
            <circle cx="680" cy="340" r="2.5" />
            <circle cx="980" cy="510" r="2.5" />
            <circle cx="310" cy="590" r="2.5" />
            <circle cx="560" cy="760" r="2.5" />
            <circle cx="860" cy="610" r="2.5" />
          </g>
        </svg>
      </div>

      {/* Layer B: After-Login Sunset Red-Shifted Geometric Gradient (Pure — No Image) */}
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${
          isAuth ? "opacity-0" : "opacity-100"
        }`}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 82% 16%, rgba(56,189,248,0.22) 0%, transparent 50%), radial-gradient(circle at 16% 84%, rgba(20,184,166,0.14) 0%, transparent 48%), linear-gradient(125deg, #060B13 0%, #0E2238 52%, #08121E 100%)",
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-[0.14]"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden
        >
          <g stroke="#7DD3FC" strokeWidth="0.85" fill="none">
            <path d="M-40 160 L220 90 L460 220 L740 120 L1020 260 L1480 140" />
            <path d="M-20 420 L190 310 L420 470 L680 340 L980 510 L1490 390" />
            <path d="M40 720 L310 590 L560 760 L860 610 L1180 740 L1460 640" />
            <path d="M220 90 L190 310 L310 590" />
            <path d="M460 220 L420 470 L560 760" />
            <path d="M740 120 L680 340 L860 610" />
            <path d="M1020 260 L980 510 L1180 740" />
          </g>
          <g fill="#BAE6FD">
            <circle cx="220" cy="90" r="2.6" />
            <circle cx="460" cy="220" r="2.6" />
            <circle cx="740" cy="120" r="2.6" />
            <circle cx="1020" cy="260" r="2.6" />
            <circle cx="190" cy="310" r="2.6" />
            <circle cx="420" cy="470" r="2.6" />
            <circle cx="680" cy="340" r="2.6" />
            <circle cx="980" cy="510" r="2.6" />
            <circle cx="310" cy="590" r="2.6" />
            <circle cx="560" cy="760" r="2.6" />
            <circle cx="860" cy="610" r="2.6" />
          </g>
        </svg>
      </div>
    </div>
  );
}
