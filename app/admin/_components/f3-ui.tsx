import Link from "next/link";

export function formatAdminDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return `${new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

export function formatMinorAmount(amount: string, currency: string): string {
  const minor = BigInt(amount);
  const scale = BigInt(100);
  const whole = minor / scale;
  const fraction = String(minor % scale).padStart(2, "0");
  return `${currency} ${new Intl.NumberFormat("en-US").format(whole)}.${fraction}`;
}

export function AdminResultNotice({
  result,
  entity,
}: {
  result: string;
  entity: string;
}) {
  if (!["success", "failed", "invalid"].includes(result)) return null;
  const success = result === "success";
  const message = success
    ? `${entity} updated successfully.`
    : result === "invalid"
      ? "Check the required fields and try again."
      : `The ${entity.toLowerCase()} could not be updated. Try again.`;
  return (
    <p
      className={`rounded-xl border p-4 text-sm ${success ? "border-green-200 bg-green-50 text-green-900" : "border-red-200 bg-red-50 text-red-900"}`}
      role={success ? "status" : "alert"}
    >
      {message}
    </p>
  );
}

export function AdminDataUnavailable({
  title,
  retryHref,
}: {
  title: string;
  retryHref: string;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-[#18314f]">{title}</h1>
      <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900" role="alert">
        Administrator data could not be loaded or verified. Refresh the page to try again.
      </p>
      <Link
        className="inline-flex min-h-11 items-center rounded-lg border border-[#18314f] px-4 py-2 font-semibold text-[#18314f]"
        href={retryHref}
      >
        Try again
      </Link>
    </main>
  );
}

export function TableEmpty({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-700">
      {children}
    </p>
  );
}

export function TableFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[#e8e4dc]">
      {children}
    </div>
  );
}
