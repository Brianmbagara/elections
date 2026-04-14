/**
 * Shared IEBC branding components.
 * Import in any app: copy this file to src/components/IEBCBrand.tsx
 */

interface IEBCLogoProps {
  size?: "sm" | "md" | "lg";
  variant?: "color" | "white";
}

export function IEBCLogo({ size = "md", variant = "color" }: IEBCLogoProps) {
  const sizes = { sm: 32, md: 44, lg: 64 };
  const px = sizes[size];
  const textColor = variant === "white" ? "text-white" : "text-slate-900";
  const subColor  = variant === "white" ? "text-white/70" : "text-slate-500";

  return (
    <div className="flex items-center gap-3">
      {/* Kenya coat of arms placeholder shield */}
      <svg width={px} height={px} viewBox="0 0 44 44" fill="none">
        <path d="M22 2L4 10v14c0 10 8 17 18 20 10-3 18-10 18-20V10L22 2z"
          fill={variant === "white" ? "rgba(255,255,255,0.15)" : "#1e2d5e"}
          stroke={variant === "white" ? "rgba(255,255,255,0.4)" : "#1d4ed8"}
          strokeWidth="1.5" />
        {/* Kenyan flag stripes */}
        <clipPath id="shield-clip">
          <path d="M22 4L6 11.5v12.5c0 9 7.5 15.5 16 18.5 8.5-3 16-9.5 16-18.5V11.5L22 4z" />
        </clipPath>
        <g clipPath="url(#shield-clip)">
          <rect x="6" y="4" width="32" height="11" fill="#006600" />
          <rect x="6" y="15" width="32" height="5" fill="#000" />
          <rect x="6" y="20" width="32" height="5" fill="#BB0000" />
          <rect x="6" y="25" width="32" height="5" fill="#000" />
          <rect x="6" y="30" width="32" height="11" fill="#006600" />
          {/* Maasai shield */}
          <ellipse cx="22" cy="22" rx="5" ry="8" fill="white" opacity="0.9" />
          <rect x="21" y="14" width="2" height="16" fill="#BB0000" />
          <path d="M14 22l4-4M14 22l4 4M30 22l-4-4M30 22l-4 4" stroke="#8B4513" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </svg>

      <div>
        <p className={`font-display font-bold leading-tight ${
          size === "sm" ? "text-sm" : size === "lg" ? "text-xl" : "text-base"
        } ${textColor}`}>
          IEBC
        </p>
        <p className={`leading-tight ${
          size === "sm" ? "text-xs" : "text-xs"
        } ${subColor}`}>
          Election System
        </p>
      </div>
    </div>
  );
}

export function IEBCStripe() {
  return (
    <div className="w-full h-1 flex">
      <div className="flex-1" style={{ background: "#006600" }} />
      <div className="flex-1" style={{ background: "#000000" }} />
      <div className="flex-1" style={{ background: "#BB0000" }} />
    </div>
  );
}

interface PhaseIndicatorProps {
  phase: string;
  className?: string;
}

const PHASE_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  SETUP:          { bg: "bg-slate-100",    text: "text-slate-700",    dot: "bg-slate-400" },
  REGISTRATION:   { bg: "bg-blue-100",     text: "text-blue-800",     dot: "bg-blue-500" },
  AUTHENTICATION: { bg: "bg-indigo-100",   text: "text-indigo-800",   dot: "bg-indigo-500" },
  VOTING:         { bg: "bg-green-100",    text: "text-green-800",    dot: "bg-green-500" },
  COUNTING:       { bg: "bg-amber-100",    text: "text-amber-800",    dot: "bg-amber-500" },
  RESULTS:        { bg: "bg-emerald-100",  text: "text-emerald-800",  dot: "bg-emerald-500" },
  AUDIT:          { bg: "bg-purple-100",   text: "text-purple-800",   dot: "bg-purple-500" },
};

export function PhaseIndicator({ phase, className = "" }: PhaseIndicatorProps) {
  const style = PHASE_STYLES[phase] ?? PHASE_STYLES.SETUP;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold
      uppercase tracking-wider rounded-full ${style.bg} ${style.text} ${className}`}>
      <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${style.dot}`} />
      {phase}
    </span>
  );
}
