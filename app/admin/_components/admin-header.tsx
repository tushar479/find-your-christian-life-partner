import Link from "next/link";
import AdminLogoutButton from "./admin-logout-button";

export default function AdminHeader() {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e8e4dc] bg-white px-5 py-3 shadow-sm">
      <Link
        className="font-semibold text-[#18314f] underline-offset-4 hover:underline"
        href="/admin"
      >
        Admin Panel
      </Link>
      <AdminLogoutButton />
    </header>
  );
}
