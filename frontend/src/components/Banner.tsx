import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

type Tone = "info" | "error" | "success" | "warn";

const TONE_ICON: Record<Tone, IconName> = {
  info: "info",
  error: "alert",
  success: "check",
  warn: "alert",
};

type BannerProps = {
  tone?: Tone;
  title?: string;
  children?: ReactNode;
  /** A button on the right, e.g. "Try again". */
  action?: ReactNode;
};

/** An inline message. Errors are announced to screen readers. */
export function Banner({ tone = "info", title, children, action }: BannerProps) {
  return (
    <div
      className={tone === "info" ? "banner" : `banner banner-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon name={TONE_ICON[tone]} />
      <div className="grow">
        {title && <div className="banner-title">{title}</div>}
        {children}
      </div>
      {action && <div className="banner-actions">{action}</div>}
    </div>
  );
}
