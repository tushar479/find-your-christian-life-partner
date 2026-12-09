import Link from "next/link";
import type { DiscoveryFilters } from "@/lib/member/discovery";

export default function DiscoveryPagination({
  filters,
  hasNext,
  pathname,
}: {
  filters: DiscoveryFilters;
  hasNext: boolean;
  pathname: string;
}) {
  if (filters.page === 1 && !hasNext) {
    return null;
  }

  return (
    <nav aria-label="Profile search pages" className="mt-6 flex justify-between">
      {filters.page > 1 ? (
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] bg-white px-4 py-2 text-sm font-semibold"
          href={buildSearchHref(pathname, filters, filters.page - 1)}
        >
          Previous
        </Link>
      ) : (
        <span />
      )}
      {hasNext && (
        <Link
          className="inline-flex min-h-11 items-center rounded-lg border border-[#d6c49e] bg-white px-4 py-2 text-sm font-semibold"
          href={buildSearchHref(pathname, filters, filters.page + 1)}
        >
          Next
        </Link>
      )}
    </nav>
  );
}

function buildSearchHref(
  pathname: string,
  filters: DiscoveryFilters,
  page: number,
) {
  const params = new URLSearchParams();
  if (filters.minimumAge !== null) {
    params.set("minimumAge", String(filters.minimumAge));
  }
  if (filters.maximumAge !== null) {
    params.set("maximumAge", String(filters.maximumAge));
  }
  if (filters.countryCode) {
    params.set("countryCode", filters.countryCode);
  }
  if (filters.stateProvince) {
    params.set("stateProvince", filters.stateProvince);
  }
  if (filters.city) {
    params.set("city", filters.city);
  }
  if (filters.educationLevel) {
    params.set("educationLevel", filters.educationLevel);
  }
  if (filters.denominationCode) {
    params.set("denominationCode", filters.denominationCode);
  }
  if (filters.baptized !== null) {
    params.set("baptized", String(filters.baptized));
  }
  params.set("page", String(page));
  return `${pathname}?${params.toString()}`;
}
