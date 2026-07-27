import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/server";
import { getHomePathForEmail } from "@/lib/auth/admin";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getServerUser();

  if (user) {
    redirect(getHomePathForEmail(user.email));
  }

  const params = await searchParams;
  const authError = params.error === "auth";

  return (
    <AuthShell subtitle="Sign in with your team account">
      <LoginForm authError={authError} />
    </AuthShell>
  );
}
