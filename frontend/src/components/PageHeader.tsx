import type { ReactNode } from "react";
import { Link } from "../router";
import { Icon } from "./Icon";

type PageHeaderProps = {
  title: string;
  subtitle?: ReactNode;
  /** Buttons shown on the right. Put the primary action last. */
  actions?: ReactNode;
  /** A link back to the parent screen, shown above the title. */
  back?: { to: string; label: string };
};

export function PageHeader({ title, subtitle, actions, back }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="grow">
        {back && (
          <Link to={back.to} className="back-link">
            <Icon name="arrow-left" size={16} />
            {back.label}
          </Link>
        )}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}
