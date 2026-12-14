import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { safeCallbackUrl } from "@/lib/validation";
import { portalHome } from "@/lib/portal";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const safeCallback = safeCallbackUrl(callbackUrl);

  const user = await getSession();
  if (user) redirect(safeCallback ?? portalHome(user.role));

  return (
    <>
      <h1 className="font-display text-2xl font-semibold tracking-tight">Staff sign in</h1>

      <div className="mt-6">
        <LoginForm callbackUrl={safeCallback ?? undefined} />
      </div>

      <div className="mt-7 text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[var(--muted)] transition-colors hover:text-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--paper)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to welcome page
        </Link>
      </div>
    </>
  );
}
