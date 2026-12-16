import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

type PagerProps = {
  page: number;
  pageCount: number;
  summary: string;
  hrefFor: (page: number) => string;
};

/** Previous/next links under a paginated list. Hidden when there is one page. */
export const Pager = ({ page, pageCount, summary, hrefFor }: PagerProps) => {
  if (pageCount <= 1) return null;
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-between gap-2 text-sm"
    >
      <span className="text-muted-foreground tabular-nums">
        Page {page} of {pageCount} · {summary}
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <Link
            href={hrefFor(page - 1)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Previous
          </Link>
        )}
        {page < pageCount && (
          <Link
            href={hrefFor(page + 1)}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Next
          </Link>
        )}
      </div>
    </nav>
  );
};

/** Parses a `?page=` search param into a positive integer (default 1). */
export const pageParam = (value: string | string[] | undefined) => {
  const parsed = Number.parseInt(typeof value === "string" ? value : "1", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
};
