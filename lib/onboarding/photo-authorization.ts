export function canManageOwnPhotos(
  accountStatus: string | null | undefined,
  profileStatus: string | null | undefined,
  hasActiveMembership: boolean,
): boolean {
  return (
    (accountStatus === "pending" &&
      (profileStatus === "draft" || profileStatus === "changes_required")) ||
    (accountStatus === "active" &&
      profileStatus === "approved" &&
      hasActiveMembership)
  );
}
