export default function AdminLogoutButton() {
  return (
    <form action="/auth/sign-out" method="post">
      <button
        className="rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        type="submit"
      >
        Sign out
      </button>
    </form>
  );
}
