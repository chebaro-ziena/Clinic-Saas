import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
};

export const PageHeader = ({
  title,
  description,
  actions,
}: PageHeaderProps) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold text-balance">{title}</h1>
      {description && (
        <p className="text-muted-foreground text-pretty">{description}</p>
      )}
    </div>
    {actions}
  </div>
);
