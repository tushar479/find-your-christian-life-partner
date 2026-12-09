import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INTEREST_STATUSES = new Set([
  "pending",
  "accepted",
  "declined",
  "withdrawn",
]);

export type MemberInterestEntry = {
  profileId: string;
  displayFirstName: string;
  status: "pending" | "accepted" | "declined" | "withdrawn";
  createdAt: string;
  acceptedAt: string | null;
};

export type BlockedMemberEntry = {
  profileId: string;
  displayFirstName: string;
  blockedAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function isInterestStatus(
  value: unknown,
): value is MemberInterestEntry["status"] {
  return typeof value === "string" && INTEREST_STATUSES.has(value);
}

function parseInterestEntries(data: unknown): MemberInterestEntry[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const entries: MemberInterestEntry[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      typeof row.profile_id !== "string" ||
      !UUID_PATTERN.test(row.profile_id) ||
      typeof row.display_first_name !== "string" ||
      !isInterestStatus(row.status) ||
      !isTimestamp(row.created_at) ||
      (row.accepted_at !== null && !isTimestamp(row.accepted_at))
    ) {
      return null;
    }

    entries.push({
      profileId: row.profile_id,
      displayFirstName: row.display_first_name,
      status: row.status,
      createdAt: row.created_at,
      acceptedAt: row.accepted_at,
    });
  }

  return entries;
}

function parseBlockedMembers(data: unknown): BlockedMemberEntry[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const entries: BlockedMemberEntry[] = [];
  for (const row of data) {
    if (
      !isRecord(row) ||
      typeof row.profile_id !== "string" ||
      !UUID_PATTERN.test(row.profile_id) ||
      typeof row.display_first_name !== "string" ||
      !isTimestamp(row.blocked_at)
    ) {
      return null;
    }

    entries.push({
      profileId: row.profile_id,
      displayFirstName: row.display_first_name,
      blockedAt: row.blocked_at,
    });
  }

  return entries;
}

export async function loadMemberInterestList(
  supabase: SupabaseClient,
  rpcName:
    | "list_own_sent_interests"
    | "list_own_received_interests"
    | "list_own_accepted_connections",
): Promise<{ ok: true; entries: MemberInterestEntry[] } | { ok: false }> {
  const { data, error } = await supabase.rpc(rpcName);
  if (error) {
    console.error("Unable to load member interactions.", {
      operation: rpcName,
      code: error.code,
    });
    return { ok: false };
  }

  const entries = parseInterestEntries(data);
  if (!entries) {
    console.error("Member interaction RPC returned invalid data.", {
      operation: rpcName,
    });
    return { ok: false };
  }

  return { ok: true, entries };
}

export async function loadBlockedMembers(
  supabase: SupabaseClient,
): Promise<{ ok: true; entries: BlockedMemberEntry[] } | { ok: false }> {
  const { data, error } = await supabase.rpc("list_own_blocked_members");
  if (error) {
    console.error("Unable to load blocked members.", { code: error.code });
    return { ok: false };
  }

  const entries = parseBlockedMembers(data);
  if (!entries) {
    console.error("Blocked-member RPC returned invalid data.");
    return { ok: false };
  }

  return { ok: true, entries };
}
