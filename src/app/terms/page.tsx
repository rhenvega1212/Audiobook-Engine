import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = {
  title: "Terms of use · Audiobook Engine",
};

export default function TermsPage() {
  return (
    <AuthShell subtitle="Terms of use" wide>
      <div className="prose-legal space-y-4 text-body-sm text-ink">
        <p className="text-slate">
          Last updated: July 27, 2026
        </p>
        <p>
          Audiobook Engine is an internal production tool for Michele Scott&apos;s
          audiobook catalog. Access is by invitation only. By signing in, you
          agree to use the service only for authorized team work.
        </p>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Use of the service
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-slate">
          <li>
            Keep your login credentials private. Do not share accounts unless
            your admin has approved it.
          </li>
          <li>
            Use the tool only for manuscript analysis, casting, production, and
            related catalog work.
          </li>
          <li>
            Do not upload content you are not authorized to process, and do not
            export or share materials outside approved channels.
          </li>
          <li>
            Admins may create, reset, or remove accounts as needed for team
            operations.
          </li>
        </ul>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Availability
        </h2>
        <p className="text-slate">
          The service is provided for internal use as-is. Features may change,
          and access may be suspended for maintenance or security reasons.
        </p>
        <h2 className="font-serif text-lg font-semibold text-burgundy">
          Contact
        </h2>
        <p className="text-slate">
          Questions about access or these terms: contact your team admin (Rhen)
          or the account owner who invited you.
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
