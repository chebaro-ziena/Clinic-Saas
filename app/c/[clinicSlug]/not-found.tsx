import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function ClinicNotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-xl font-semibold">Clinic not found</h1>
      <p className="text-muted-foreground text-sm text-pretty">
        Check the booking link you received from your clinic.
      </p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Go home
      </Link>
    </main>
  );
}
