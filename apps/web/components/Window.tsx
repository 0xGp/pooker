import type { ReactNode } from "react";

export interface WindowProps {
  title: string;
  icon?: ReactNode;
  /** Extra controls on the right side of the title bar. */
  controls?: ReactNode;
  children: ReactNode;
  statusbar?: ReactNode;
  flush?: boolean;
  headingLevel?: 1 | 2;
  className?: string;
  id?: string;
}

/** An XP-era app window: blue title bar with a small icon, 1px border, white body. */
export function Window({ title, icon, controls, children, statusbar, flush, headingLevel = 2, className, id }: WindowProps) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <section className={`win ${className ?? ""}`} aria-labelledby={id ? `${id}-title` : undefined} id={id}>
      <div className="win__title">
        {icon}
        <Heading id={id ? `${id}-title` : undefined}>{title}</Heading>
        {controls}
      </div>
      <div className={flush ? "win__body win__body--flush" : "win__body"}>{children}</div>
      {statusbar ? <div className="win__statusbar">{statusbar}</div> : null}
    </section>
  );
}
