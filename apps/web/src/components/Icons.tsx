import React from "react";
import type { StaffMember } from "../data/types";

interface IconProps {
  className?: string;
}

export function BrandLogo({ className = "w-7 h-7" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="16" fill="#E8F2EE" stroke="#3A6B5C" strokeWidth="1.75" />
      <path
        d="M18 10V18L23 21"
        stroke="#3A6B5C"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 22.5C10.5 17.5 14 14 18 14C14 17 13.5 21 15 24.5C12.5 24.5 10.5 24 10.5 22.5Z"
        fill="#3A6B5C"
        fillOpacity="0.22"
      />
      <circle cx="18" cy="18" r="1.75" fill="#3A6B5C" />
    </svg>
  );
}

export function HomeIcon({ className = "w-5 h-5" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V20a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" />
    </svg>
  );
}

export function ClockIcon({ className = "w-5 h-5" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}

export function CalendarIcon({ className = "w-5 h-5" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
      <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
    </svg>
  );
}

export function LeafIcon({ className = "w-5 h-5" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M19 4C11 4 6 9 6 17c0 1.2.2 2.2.5 3C14 20 19 15 19 4Z" />
      <path d="M6 20c3-3 6.5-6.5 10-9.5" />
    </svg>
  );
}

export function FileReportIcon({ className = "w-5 h-5" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  );
}

export function CoffeeIcon({ className = "w-4 h-4" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 10h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-4Z" />
      <path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17" />
      <path d="M8 6c0-1 .8-1.5.8-2.5M12 6c0-1 .8-1.5.8-2.5" />
    </svg>
  );
}

export function CheckCircleIcon({ className = "w-4 h-4" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.2 2.3 2.3 4.7-4.8" />
    </svg>
  );
}

export function DownloadIcon({ className = "w-4 h-4" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 4v11m0 0-4-4m4 4 4-4M4 18.5h16" />
    </svg>
  );
}

export function WarningIcon({ className = "w-4 h-4" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4.5M12 17h.01" />
    </svg>
  );
}

export function PlusIcon({ className = "w-4 h-4" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function CloseIcon({ className = "w-4 h-4" }: IconProps): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

const AVATAR_TONES: Record<StaffMember["avatarTone"], string> = {
  sage: "bg-sage-soft text-sage border-sage-border",
  peach: "bg-peach-soft text-peach-deep border-[#F3D1C5]",
  mist: "bg-mist-soft text-mist-ink border-[#CDE0EA]",
  sand: "bg-sand-soft text-sand-ink border-[#E7DAC3]",
  rose: "bg-[#F7ECF0] text-[#8E4A63] border-[#E8CFD8]",
};

export function StaffAvatar({
  initials,
  tone,
  size = "md",
}: {
  initials: string;
  tone: StaffMember["avatarTone"];
  size?: "sm" | "md" | "lg";
}): React.ReactElement {
  const sizeClass =
    size === "sm"
      ? "w-8 h-8 text-xs"
      : size === "lg"
        ? "w-11 h-11 text-sm"
        : "w-9 h-9 text-xs";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-semibold tracking-tight ${sizeClass} ${AVATAR_TONES[tone]}`}
    >
      {initials}
    </span>
  );
}
