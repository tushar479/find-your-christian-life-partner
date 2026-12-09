import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REPORT_CATEGORIES = new Set([
  "fake_profile",
  "suspicious_behavior",
  "harassment",
  "inappropriate_content",
  "misleading_information",
  "other",
]);

export type AdminMemberReport = {
  reportId: string;
  reportedProfileId: string;
  reportedDisplayName: string;
  category: string;
  description: string;
  status: "pending" | "reviewed" | "closed";
  createdAt: string;
  reviewedAt: string | null;
  internalNotes: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function parseReports(data: unknown): AdminMemberReport[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const reports: AdminMemberReport[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      typeof row.report_id !== "string" ||
      !UUID_PATTERN.test(row.report_id) ||
      typeof row.reported_profile_id !== "string" ||
      !UUID_PATTERN.test(row.reported_profile_id) ||
      typeof row.reported_display_name !== "string" ||
      typeof row.category !== "string" ||
      !REPORT_CATEGORIES.has(row.category) ||
      typeof row.description !== "string" ||
      (row.status !== "pending" &&
        row.status !== "reviewed" &&
        row.status !== "closed") ||
      !isTimestamp(row.created_at) ||
      (row.reviewed_at !== null && !isTimestamp(row.reviewed_at)) ||
      (row.internal_notes !== null &&
        typeof row.internal_notes !== "string")
    ) {
      return null;
    }

    reports.push({
      reportId: row.report_id,
      reportedProfileId: row.reported_profile_id,
      reportedDisplayName: row.reported_display_name,
      category: row.category,
      description: row.description,
      status: row.status,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
      internalNotes: row.internal_notes,
    });
  }

  return reports;
}

export async function loadAdminMemberReports(
  supabase: SupabaseClient,
  status: AdminMemberReport["status"],
): Promise<{ ok: true; reports: AdminMemberReport[] } | { ok: false }> {
  const { data, error } = await supabase.rpc("admin_list_member_reports", {
    p_status: status,
  });
  if (error) {
    console.error("Unable to load administrator member reports.", {
      code: error.code,
    });
    return { ok: false };
  }

  const reports = parseReports(data);
  if (!reports) {
    console.error("Administrator report RPC returned invalid data.");
    return { ok: false };
  }

  return { ok: true, reports };
}
