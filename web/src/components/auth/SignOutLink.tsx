// Small "sign out" button for the authenticator pages (e.g. wrong account, phone not at hand).
import { signOut } from "@/lib/auth/actions";

export function SignOutLink({ label }: { label: string }) {
  return (
    <form action={signOut} className="mt-6 border-t border-neutral-200 pt-4">
      <button type="submit" className="text-sm text-neutral-600 underline hover:text-neutral-900">
        {label}
      </button>
    </form>
  );
}
