import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/server";
import { getHomePathForEmail } from "@/lib/auth/admin";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "./forgot-form";

export default async function ForgotPasswordPage() {
  const user = await getServerUser();

  if (user) {
    redirect(getHomePathForEmail(user.email));
  }

  return (
    <AuthShell subtitle="Reset your password">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
