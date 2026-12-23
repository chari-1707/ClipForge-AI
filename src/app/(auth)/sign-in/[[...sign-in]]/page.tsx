import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { KeyRound } from "lucide-react";
import { isClerkConfigured } from "@/config/env";
import { Button } from "@/components/ui/button";

export default function SignInPage() {
  if (!isClerkConfigured()) {
    return (
      <div className="studio-card w-full max-w-md rounded-2xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.1] bg-[#14141b] text-[#60a5fa]">
          <KeyRound className="h-5 w-5" />
        </div>
        <h2 className="text-lg font-semibold text-[#f4f4f5]">
          Clerk keys not configured
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
          Add <code className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[#f4f4f5]">NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
          <code className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[#f4f4f5]">CLERK_SECRET_KEY</code> to{" "}
          <code className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[#f4f4f5]">.env</code> to enable real authentication.
        </p>
        <div className="mt-6 flex justify-center gap-2.5">
          <Button variant="outline" size="sm" asChild>
            <Link href="/">Back Home</Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/dashboard">Inspect Dashboard Shell</Link>
          </Button>
        </div>
      </div>
    );
  }

  return <SignIn fallbackRedirectUrl="/dashboard" signUpUrl="/sign-up" />;
}
