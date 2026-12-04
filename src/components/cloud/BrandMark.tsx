import type { Destination } from "@/lib/cloud/types";

/**
 * Simple generic marks drawn with SVG so each service is recognisable by colour
 * and shape. These are deliberately not the vendors' real logos.
 */
export function BrandMark({ id, size = 40 }: { id: Destination; size?: number }) {
  const r = Math.round(size * 0.25);
  const common = { width: size, height: size, viewBox: "0 0 40 40", "aria-hidden": true } as const;
  switch (id) {
    case "sheets":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#e7f6ec" />
          <rect x="11" y="8" width="18" height="24" rx="2.5" fill="#1e8e3e" />
          <path d="M14 15h12M14 20h12M14 25h12M20 13v15" stroke="#fff" strokeWidth="1.6" />
        </svg>
      );
    case "drive":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#eef4fe" />
          <path d="M16 9h8l9 15h-8z" fill="#fbbc04" />
          <path d="M16 9 7 24l4 7 9-15z" fill="#1e8e3e" />
          <path d="M11 31h18l4-7H15z" fill="#4285f4" />
        </svg>
      );
    case "dropbox":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#e8f0fe" />
          <path d="m14 9 6 4-6 4-6-4zM26 9l6 4-6 4-6-4zM14 17l6 4-6 4-6-4zM26 17l6 4-6 4-6-4zM20 26l6-3.5V25l-6 4-6-4v-2.5z" fill="#0061fe" />
        </svg>
      );
    case "onedrive":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#e6f2fb" />
          <path d="M12 28a6 6 0 0 1-.8-11.95A8 8 0 0 1 26.4 14 6.5 6.5 0 0 1 29 28z" fill="#0f6cbd" />
        </svg>
      );
    case "notion":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#f1f1ef" />
          <rect x="10" y="9" width="20" height="22" rx="3" fill="#fff" stroke="#191919" strokeWidth="2" />
          <path d="M15 26V14l10 12V14" fill="none" stroke="#191919" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
      );
    case "slack":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#f8eefa" />
          <rect x="17" y="8" width="5" height="14" rx="2.5" fill="#36c5f0" />
          <rect x="18" y="18" width="5" height="14" rx="2.5" fill="#2eb67d" transform="rotate(90 20.5 25)" />
          <rect x="22" y="18" width="5" height="14" rx="2.5" fill="#ecb22e" />
          <rect x="13" y="14" width="5" height="14" rx="2.5" fill="#e01e5a" transform="rotate(90 15.5 21)" />
        </svg>
      );
    case "email":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#eef2ff" />
          <rect x="9" y="12" width="22" height="16" rx="3" fill="#4f46e5" />
          <path d="m10 14 10 7 10-7" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "webhook":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#f1f5f9" />
          <circle cx="20" cy="12" r="3.5" fill="none" stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="12" cy="26" r="3.5" fill="none" stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="28" cy="26" r="3.5" fill="none" stroke="#0f172a" strokeWidth="2.2" />
          <path d="M18 15.5 13.5 23M22 15.5l4.5 7.5M15.5 26h9" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "download":
      return (
        <svg {...common}>
          <rect width="40" height="40" rx={r / (size / 40)} fill="#f1f5f9" />
          <path d="M20 10v14m0 0-5-5m5 5 5-5M11 26v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" fill="none" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}
