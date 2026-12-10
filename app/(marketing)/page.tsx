import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-4xl font-semibold text-balance">
        Online booking for your clinic
      </h1>
      <p className="text-muted-foreground text-pretty">
        Publish your availability and let patients book open appointments in
        seconds.
      </p>
      <Link href="/sign-in" className={buttonVariants()}>
        Get started
      </Link>
    </main>
  );
}
