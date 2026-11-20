import { useId } from "react";

/** DriftWatch mark: a metric line that leaves its dashed baseline and trips an alert dot. */
export function LogoMark({ size = 28 }: { size?: number }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4C63FF" /><stop offset="1" stopColor="#8A5CFF" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id})`} />
      <path d="M5 21H27" stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" strokeDasharray="2.5 2.5" strokeLinecap="round" />
      <path d="M5 21H10L14 12L18 22L22 14L26.5 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="26.5" cy="9" r="3.2" fill="#FF5C69" stroke="#fff" strokeWidth="1.6" />
    </svg>
  );
}

export default function Logo({ size = 28, light = true, href = "#/" }: { size?: number; light?: boolean; href?: string }) {
  return (
    <a className={`logo ${light ? "on-dark" : "on-light"}`} href={href} aria-label="DriftWatch home">
      <LogoMark size={size} /><span>DriftWatch</span>
    </a>
  );
}
