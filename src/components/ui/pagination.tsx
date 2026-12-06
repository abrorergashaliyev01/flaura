import Link from "next/link";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/icon";

/** Cursor pagination / page pagination links that preserve other query params. */
export function Pagination({
  basePath,
  params,
  page,
  pageCount,
  labels,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageCount: number;
  labels: { previous: string; next: string; page: string; of: string };
}) {
  if (pageCount <= 1) return null;

  const href = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) search.set(key, value);
    }
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };

  const linkClass =
    "inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink-700 transition hover:border-sand-300 hover:bg-cream-50";

  return (
    <nav className="flex items-center justify-between gap-3 pt-4" aria-label="pagination">
      <span className="text-xs text-ink-400">
        {labels.page} {page} {labels.of} {pageCount}
      </span>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link className={linkClass} href={href(page - 1)}>
            <Icon name="chevron-left" className="size-4" />
            {labels.previous}
          </Link>
        ) : (
          <span className={cn(linkClass, "pointer-events-none opacity-40")}>
            <Icon name="chevron-left" className="size-4" />
            {labels.previous}
          </span>
        )}
        {page < pageCount ? (
          <Link className={linkClass} href={href(page + 1)}>
            {labels.next}
            <Icon name="chevron-right" className="size-4" />
          </Link>
        ) : (
          <span className={cn(linkClass, "pointer-events-none opacity-40")}>
            {labels.next}
            <Icon name="chevron-right" className="size-4" />
          </span>
        )}
      </div>
    </nav>
  );
}
