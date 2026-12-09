export function formatSubmittedAt(value: string | null): string {
  if (value === null) {
    return "time unavailable";
  }

  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return "time unavailable";
  }

  const hour = date.getUTCHours();
  const displayHour = hour % 12 || 12;
  const period = hour < 12 ? "AM" : "PM";
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const seconds = String(date.getUTCSeconds()).padStart(2, "0");

  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()}, ${displayHour}:${minutes}:${seconds} ${period} UTC`;
}
