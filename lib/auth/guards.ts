import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const requireUser = async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in");
  return session.user;
};
