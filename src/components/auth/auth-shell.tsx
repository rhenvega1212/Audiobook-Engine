import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";

export function AuthShell({
  children,
  subtitle,
  wide,
}: {
  children: React.ReactNode;
  subtitle?: string;
  wide?: boolean;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12">
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="mb-8 text-center">
          <Link
            href="/login"
            className="font-serif text-2xl font-semibold tracking-tight text-burgundy"
          >
            Audiobook Engine
          </Link>
          <p className="mt-2 font-serif text-sm italic text-slate">
            Pour, pair, produce.
          </p>
          {subtitle ? (
            <p className="mt-4 text-body-sm text-slate">{subtitle}</p>
          ) : null}
        </div>
        <Card>
          <CardContent className="pt-6">{children}</CardContent>
        </Card>
        <p className="mt-6 text-center text-xs text-slate">
          <Link href="/terms" className="underline-offset-2 hover:underline">
            Terms of use
          </Link>
          <span className="mx-2 text-border" aria-hidden>
            ·
          </span>
          <Link href="/privacy" className="underline-offset-2 hover:underline">
            Privacy
          </Link>
        </p>
      </div>
    </main>
  );
}
