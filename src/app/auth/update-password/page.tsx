import { redirect } from "next/navigation";
import { getServerUser } from "@/lib/supabase/server";
import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "./update-password-form";

export default async function UpdatePasswordPage() {
  const user = await getServerUser();

  if (!user) {
    redirect("/login/forgot");
  }

  return (
    <AuthShell subtitle="Set a new password">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
