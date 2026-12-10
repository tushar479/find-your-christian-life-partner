export type SearchParams = Record<string, string | string[] | undefined>;

export function pageHref(
  params: SearchParams,
  parameter: string,
  page: number,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === parameter || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      query.append(key, item);
    }
  }
  query.set(parameter, String(page));
  return `?${query.toString()}`;
}

export function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export function parsePage(value: string | string[] | undefined): number {
  const parsed = Number(firstParam(value));
  return Number.isSafeInteger(parsed) && parsed > 0
    ? Math.min(parsed, 1000)
    : 1;
}

export function parseText(
  value: string | string[] | undefined,
  maximumLength = 200,
): string | null {
  const text = firstParam(value).trim();
  if (!text) return null;
  if (
    text.length > maximumLength ||
    /[\u0000-\u001f\u007f]/.test(text)
  ) {
    return null;
  }
  return text;
}

export function parseChoice<const T extends readonly string[]>(
  value: string | string[] | undefined,
  choices: T,
): T[number] | null {
  const candidate = firstParam(value);
  return choices.includes(candidate) ? (candidate as T[number]) : null;
}

export function parseUuid(value: FormDataEntryValue | null): string | null {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
    ? value
    : null;
}

export function isUuidString(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export function parseReason(value: FormDataEntryValue | null): string | null {
  if (typeof value !== "string") return null;
  const reason = value.trim();
  return reason.length >= 3 &&
    reason.length <= 200 &&
    !/[\u0000-\u001f\u007f]/.test(reason)
    ? reason
    : null;
}

export function parseUtcDate(
  value: string | string[] | undefined,
  endOfDay = false,
): string | null {
  const candidate = firstParam(value).trim();
  if (!candidate) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
  const date = new Date(`${candidate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== candidate) {
    return null;
  }
  if (endOfDay) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}
