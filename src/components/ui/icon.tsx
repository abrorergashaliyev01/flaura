import { cn } from "@/lib/cn";

export type IconName =
  | "flower"
  | "heart"
  | "bag"
  | "box"
  | "store"
  | "users"
  | "plus"
  | "pencil"
  | "trash"
  | "qr"
  | "download"
  | "logout"
  | "globe"
  | "check"
  | "check-circle"
  | "alert"
  | "info"
  | "chevron-left"
  | "chevron-right"
  | "chevron-down"
  | "menu"
  | "x"
  | "search"
  | "phone"
  | "instagram"
  | "telegram"
  | "external"
  | "sparkles"
  | "clock"
  | "map-pin"
  | "link"
  | "arrow-right"
  | "arrow-left"
  | "refresh"
  | "image"
  | "upload"
  | "user"
  | "lock"
  | "archive"
  | "rotate"
  | "package"
  | "home"
  | "grid"
  | "eye"
  | "sliders"
  | "receipt"
  | "leaf";

type IconProps = {
  name: IconName;
  className?: string;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
};

/** Hand-tuned 24px icon set. Stroke-first, rounded, matching the UI weight. */
export function Icon({ name, className, strokeWidth = 1.7, ...rest }: IconProps) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: cn("size-5 shrink-0", className),
    "aria-hidden": rest["aria-hidden"] ?? true,
    focusable: "false" as const,
  };

  switch (name) {
    case "flower":
      return (
        <svg {...common}>
          <path d="M12 12c-1.7-1.5-2.4-3.4-1.9-5.1.4-1.4 1.7-2.4 3.1-2.4 1.4 0 2.7 1 3.1 2.4.5 1.7-.2 3.6-1.9 5.1" />
          <path d="M12 12c2.2-.4 4.1.3 5 1.8.7 1.3.4 2.9-.7 3.8-1.3 1.1-3.2 1-4.8-.2" />
          <path d="M12 12c.4 2.2-.3 4.1-1.8 5-1.3.7-2.9.4-3.8-.7-1.1-1.3-1-3.2.2-4.8" />
          <path d="M12 12c-1.5 1.7-3.4 2.4-5.1 1.9-1.4-.4-2.4-1.7-2.4-3.1 0-1.4 1-2.7 2.4-3.1C8.6 7.2 10.5 7.9 12 9.6" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "heart":
      return (
        <svg {...common}>
          <path d="M20.8 5.6a5.1 5.1 0 0 0-7.2 0L12 7.2l-1.6-1.6a5.1 5.1 0 0 0-7.2 7.2l1.6 1.6L12 21l7.2-6.6 1.6-1.6a5.1 5.1 0 0 0 0-7.2Z" />
        </svg>
      );
    case "bag":
      return (
        <svg {...common}>
          <path d="M5.4 8h13.2l1 12H4.4l1-12Z" />
          <path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3" />
        </svg>
      );
    case "box":
      return (
        <svg {...common}>
          <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z" />
          <path d="m3.5 7.5 8.5 4.6 8.5-4.6M12 12.1V21" />
        </svg>
      );
    case "store":
      return (
        <svg {...common}>
          <path d="M3 9.5V20h18V9.5" />
          <path d="M4 4h16l1 5.5a2.6 2.6 0 0 1-5.1.4 2.6 2.6 0 0 1-5.1 0 2.6 2.6 0 0 1-5.1 0A2.6 2.6 0 0 1 3 9.5L4 4Z" />
          <path d="M9.5 20v-5h5v5" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.4" />
          <path d="M2.8 20a6.2 6.2 0 0 1 12.4 0" />
          <path d="M16 5.2a3.2 3.2 0 0 1 0 6.1M17.5 20a6 6 0 0 0-2.1-4.6" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "pencil":
      return (
        <svg {...common}>
          <path d="m4 16.5-.7 4.2 4.2-.7L19.2 8.3a2.1 2.1 0 0 0-3-3L4 16.5Z" />
          <path d="m14.5 6.5 3 3" />
        </svg>
      );
    case "trash":
      return (
        <svg {...common}>
          <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
          <path d="M10.5 11v5M13.5 11v5" />
        </svg>
      );
    case "qr":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="6" height="6" rx="1.2" />
          <rect x="14.5" y="3.5" width="6" height="6" rx="1.2" />
          <rect x="3.5" y="14.5" width="6" height="6" rx="1.2" />
          <path d="M14.5 14.5h2.5v2.5H14.5zM20.5 14.5v6h-6v-2M14.5 10.5h6M10.5 3.5v6M3.5 10.5h6" />
        </svg>
      );
    case "download":
      return (
        <svg {...common}>
          <path d="M12 3.5v11m0 0 4-4m-4 4-4-4" />
          <path d="M4 16.5V20h16v-3.5" />
        </svg>
      );
    case "logout":
      return (
        <svg {...common}>
          <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14" />
          <path d="M10 8.5 6.5 12l3.5 3.5M6.5 12H16" />
        </svg>
      );
    case "globe":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5c2.5 2.4 3.7 5.2 3.7 8.5S14.5 18.1 12 20.5C9.5 18.1 8.3 15.3 8.3 12S9.5 5.9 12 3.5Z" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="m5 12.5 4.2 4.2L19 6.8" />
        </svg>
      );
    case "check-circle":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="m8 12.3 2.6 2.6L16 9.5" />
        </svg>
      );
    case "alert":
      return (
        <svg {...common}>
          <path d="M12 4 2.8 20h18.4L12 4Z" />
          <path d="M12 9.5v4.5" />
          <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "info":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 11v5.5" />
          <circle cx="12" cy="7.8" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );
    case "chevron-left":
      return (
        <svg {...common}>
          <path d="m14.5 5.5-6.5 6.5 6.5 6.5" />
        </svg>
      );
    case "chevron-right":
      return (
        <svg {...common}>
          <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
        </svg>
      );
    case "chevron-down":
      return (
        <svg {...common}>
          <path d="m5.5 9.5 6.5 6.5 6.5-6.5" />
        </svg>
      );
    case "menu":
      return (
        <svg {...common}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "x":
      return (
        <svg {...common}>
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case "search":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
      );
    case "phone":
      return (
        <svg {...common}>
          <path d="M6.5 3.5h3l1.4 3.6-2 1.4a11.5 11.5 0 0 0 6.6 6.6l1.4-2 3.6 1.4v3a2 2 0 0 1-2.2 2C11.4 18.8 5.2 12.6 4.5 5.7a2 2 0 0 1 2-2.2Z" />
        </svg>
      );
    case "instagram":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.9" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case "telegram":
      return (
        <svg {...common}>
          <path d="m21 4.5-3.3 15c-.2 1-.9 1.2-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6 8.5-7.7c.4-.3-.1-.5-.6-.2L6.9 13.1l-4.4-1.4c-1-.3-1-1 .2-1.4l16.7-6.4c.8-.3 1.5.2 1.6 1Z" />
        </svg>
      );
    case "external":
      return (
        <svg {...common}>
          <path d="M14 4h6v6M20 4l-8.5 8.5" />
          <path d="M18 14v5.5H4.5V6H10" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...common}>
          <path d="M12 3.5c.6 3.7 2.3 5.4 6 6-3.7.6-5.4 2.3-6 6-.6-3.7-2.3-5.4-6-6 3.7-.6 5.4-2.3 6-6Z" />
          <path d="M18.5 14.5c.3 1.7 1 2.4 2.7 2.7-1.7.3-2.4 1-2.7 2.7-.3-1.7-1-2.4-2.7-2.7 1.7-.3 2.4-1 2.7-2.7Z" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 1.8" />
        </svg>
      );
    case "map-pin":
      return (
        <svg {...common}>
          <path d="M19 10.5c0 5-7 10-7 10s-7-5-7-10a7 7 0 0 1 14 0Z" />
          <circle cx="12" cy="10.5" r="2.5" />
        </svg>
      );
    case "link":
      return (
        <svg {...common}>
          <path d="M10 14.5a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.6 7.2" />
          <path d="M14 9.5a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.2-1.2" />
        </svg>
      );
    case "arrow-right":
      return (
        <svg {...common}>
          <path d="M4 12h15m0 0-5-5m5 5-5 5" />
        </svg>
      );
    case "arrow-left":
      return (
        <svg {...common}>
          <path d="M20 12H5m0 0 5-5m-5 5 5 5" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20 11a8 8 0 1 0-1.2 5" />
          <path d="M20 5v6h-6" />
        </svg>
      );
    case "image":
      return (
        <svg {...common}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
          <circle cx="9" cy="10" r="1.6" />
          <path d="m4 17 4.5-4 4 3.5 3-2.5 4.5 3.5" />
        </svg>
      );
    case "upload":
      return (
        <svg {...common}>
          <path d="M12 16.5v-12m0 0-4 4m4-4 4 4" />
          <path d="M4 15.5V20h16v-4.5" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.8" />
          <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
        </svg>
      );
    case "lock":
      return (
        <svg {...common}>
          <rect x="4.5" y="10" width="15" height="10.5" rx="2.5" />
          <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
        </svg>
      );
    case "archive":
      return (
        <svg {...common}>
          <rect x="3.5" y="4" width="17" height="4.5" rx="1.2" />
          <path d="M5 8.5V20h14V8.5M10 12h4" />
        </svg>
      );
    case "rotate":
      return (
        <svg {...common}>
          <path d="M4 5v5h5" />
          <path d="M5.1 10a7.5 7.5 0 1 1 1 7.4" />
        </svg>
      );
    case "package":
      return (
        <svg {...common}>
          <path d="M12 3 4 7.2v9.6L12 21l8-4.2V7.2L12 3Z" />
          <path d="m4 7.2 8 4.3 8-4.3M12 11.5V21M8 5.1l8 4.2" />
        </svg>
      );
    case "home":
      return (
        <svg {...common}>
          <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4v-9.5Z" />
        </svg>
      );
    case "grid":
      return (
        <svg {...common}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "eye":
      return (
        <svg {...common}>
          <path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...common}>
          <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="17" r="2" />
        </svg>
      );
    case "receipt":
      return (
        <svg {...common}>
          <path d="M6 3.5h12V21l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21V3.5Z" />
          <path d="M9 8h6M9 12h6M9 16h4" />
        </svg>
      );
    case "leaf":
      return (
        <svg {...common}>
          <path d="M20 4c-8 0-14 4-14 10a6 6 0 0 0 6 6c6 0 8-8 8-16Z" />
          <path d="M4 21c2-5 6-8 11-10" />
        </svg>
      );
    default:
      return null;
  }
}
