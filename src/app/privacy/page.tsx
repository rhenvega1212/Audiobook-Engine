import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = {
  title: "Privacy · Audiobook Engine",
};

export default function PrivacyPage() {
  return (
    <AuthShell subtitle="Privacy" wide>
      <div className="prose-legal space-y-4 text-body-sm text-ink">
        <p className="text-slate">Last updated: July 27, 2026</p>
        <p>
          This privacy notice explains how Audiobook Engine handles information
          for invited team members. It is not a consumer-facing product; access
          is limited to authorized collaborators.
        </p>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Information we process
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-slate">
          <li>
            <strong className="font-medium text-ink">Account data:</strong>{" "}
            email address and authentication credentials managed through
            Supabase Auth.
          </li>
          <li>
            <strong className="font-medium text-ink">Production data:</strong>{" "}
            manuscripts, character/voice assignments, pronunciations, exports,
            and related project records you create in the app.
          </li>
          <li>
            <strong className="font-medium text-ink">Usage signals:</strong>{" "}
            basic operational logs needed to run and secure the service (for
            example sign-in activity and error diagnostics).
          </li>
        </ul>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          How we use it
        </h2>
        <p className="text-slate">
          We use this information only to operate the audiobook production
          workflow, manage team access, and maintain the service. We do not sell
          personal information.
        </p>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Sharing
        </h2>
        <p className="text-slate">
          Data may be processed by infrastructure providers that host the app
          and auth (for example Vercel and Supabase), and by AI/voice vendors
          when you use features that call those services. Sharing is limited to
          what those features require.
        </p>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Retention &amp; access
        </h2>
        <p className="text-slate">
          Account and project data are retained while your team uses the tool.
          Admins can remove accounts. Contact your admin if you need access
          corrected or removed.
        </p>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Contact
        </h2>
        <p className="text-slate">
          Privacy questions: contact your team admin or the account owner who
          invited you.
        </p>
        <p className="pt-2">
          <Link href="/login" className="text-teal underline-offset-2 hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
