import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listBookableClinics } from "@/features/booking/service";
import { appUrl } from "@/lib/app-url";

/**
 * Landing page plus the booking page of every clinic taking bookings.
 * Built per request (reads the DB), so `next build` needs no database.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = appUrl();
  const clinics = await listBookableClinics();
  return [
    { url: base, changeFrequency: "monthly", priority: 1 },
    ...clinics.map((clinic) => ({
      url: `${base}/c/${clinic.slug}`,
      lastModified: clinic.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
