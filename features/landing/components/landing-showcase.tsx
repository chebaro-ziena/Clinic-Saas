"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ChevronDownIcon } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n/messages/en";
import { cn } from "@/lib/utils";
import analyticsImage from "@/public/landing/analytics.jpg";
import clinicImage from "@/public/landing/clinic.jpg";
import dashboardImage from "@/public/landing/dashboard.jpg";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const SCRUB_SMOOTHING = 1;
const MOTION_QUERY =
  "(min-width: 768px) and (prefers-reduced-motion: no-preference)";

/** Images for `home.steps`, in the same order. */
const STEP_IMAGES: StaticImageData[] = [
  clinicImage,
  dashboardImage,
  analyticsImage,
];

type LandingShowcaseProps = { text: Messages["home"] };

/**
 * Pre-login landing page with scroll-driven image animations (GSAP ScrollTrigger).
 * Without motion (small screens, reduced motion, no JS) it is a plain stacked page.
 * Only transform and opacity are animated.
 */
export const LandingShowcase = ({ text }: LandingShowcaseProps) => {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERY, () => {
        const showcase =
          root.current?.querySelector<HTMLElement>("[data-showcase]");
        showcase?.setAttribute("data-animated", "");

        gsap.fromTo(
          "[data-hero-image]",
          { scale: 0.86, rotateX: 14, autoAlpha: 0.6 },
          {
            scale: 1,
            rotateX: 0,
            autoAlpha: 1,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-hero-image]",
              start: "top 90%",
              end: "center 55%",
              scrub: SCRUB_SMOOTHING,
            },
          },
        );

        const steps = gsap.utils.toArray<HTMLElement>("[data-step]");
        gsap.set(steps.slice(1), { autoAlpha: 0 });
        const timeline = gsap.timeline({
          defaults: { ease: "power1.inOut" },
          scrollTrigger: {
            trigger: showcase,
            pin: true,
            start: "top top",
            end: `+=${steps.length * 100}%`,
            scrub: SCRUB_SMOOTHING,
          },
        });
        steps.forEach((step, index) => {
          const image = step.querySelector("[data-step-image]");
          timeline.fromTo(
            image,
            { scale: 1.12 },
            { scale: 1, duration: 1 },
            index,
          );
          const next = steps[index + 1];
          if (!next) return;
          timeline
            .to(step, { autoAlpha: 0, y: -40, duration: 0.4 }, index + 0.7)
            .fromTo(
              next,
              { autoAlpha: 0, y: 40 },
              { autoAlpha: 1, y: 0, duration: 0.4 },
              "<",
            );
        });

        gsap.fromTo(
          "[data-parallax]",
          { yPercent: -12 },
          {
            yPercent: 12,
            ease: "none",
            scrollTrigger: {
              trigger: "[data-final]",
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        );

        return () => showcase?.removeAttribute("data-animated");
      });
    },
    { scope: root },
  );

  // Block layout on purpose: a flex parent would shrink GSAP's pin-spacer
  // and drop the pinned section's scroll room.
  return (
    <div ref={root}>
      <section className="mx-auto flex w-full max-w-5xl flex-col items-center gap-6 px-6 pt-10 pb-16 text-center">
        <h1 className="text-4xl font-semibold text-balance md:text-5xl">
          {text.title}
        </h1>
        <p className="text-muted-foreground max-w-2xl text-lg text-pretty">
          {text.lead}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href="/sign-in" className={buttonVariants({ size: "lg" })}>
            {text.cta}
          </Link>
          <Link
            href="/portal"
            className={buttonVariants({ size: "lg", variant: "outline" })}
          >
            {text.myAppointments}
          </Link>
        </div>
        <p className="text-muted-foreground flex items-center gap-1 text-sm">
          <ChevronDownIcon
            className="size-4 motion-safe:animate-bounce"
            aria-hidden
          />
          {text.scrollHint}
        </p>
        <div className="mt-6 w-full perspective-[1200px]">
          <div
            data-hero-image
            className="overflow-hidden rounded-2xl border shadow-2xl will-change-transform"
          >
            <Image
              src={dashboardImage}
              alt={text.steps[1]?.alt ?? ""}
              priority
              placeholder="blur"
              sizes="(min-width: 1024px) 1024px, 100vw"
              className="h-auto w-full"
            />
          </div>
        </div>
      </section>

      <section
        data-showcase
        aria-label={text.showcaseLabel}
        className="group bg-muted/40 flex flex-col justify-center py-16 data-animated:min-h-svh"
      >
        <div className="mx-auto grid w-full max-w-5xl gap-16 px-6 group-data-animated:gap-0">
          {text.steps.map((step, index) => {
            const image = STEP_IMAGES[index];
            return (
              <article
                key={step.title}
                data-step
                className="grid items-center gap-8 group-data-animated:[grid-area:1/1] md:grid-cols-2"
              >
                {image && (
                  <div className="overflow-hidden rounded-2xl border shadow-lg">
                    <Image
                      data-step-image
                      src={image}
                      alt={step.alt}
                      placeholder="blur"
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="h-auto w-full will-change-transform"
                    />
                  </div>
                )}
                <div className="flex flex-col gap-3 text-start">
                  <span className="text-muted-foreground text-sm font-medium tabular-nums">
                    {String(index + 1).padStart(2, "0")} /{" "}
                    {String(text.steps.length).padStart(2, "0")}
                  </span>
                  <h2 className="text-3xl font-semibold text-balance">
                    {step.title}
                  </h2>
                  <p className="text-muted-foreground text-lg text-pretty">
                    {step.body}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section
        data-final
        className="relative isolate overflow-hidden px-6 py-28 text-center text-white"
      >
        <div data-parallax className="absolute inset-x-0 -inset-y-[15%] -z-10">
          <Image
            src={clinicImage}
            alt=""
            fill
            placeholder="blur"
            sizes="100vw"
            className="object-cover"
          />
        </div>
        <div className="absolute inset-0 -z-10 bg-black/60" aria-hidden />
        <div className="mx-auto flex max-w-xl flex-col items-center gap-4">
          <h2 className="text-3xl font-semibold text-balance md:text-4xl">
            {text.finalTitle}
          </h2>
          <p className="text-lg text-pretty text-white/80">{text.finalLead}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link
              href="/sign-in"
              className={buttonVariants({ size: "lg", variant: "secondary" })}
            >
              {text.signIn}
            </Link>
            <Link
              href="/portal"
              className={cn(
                buttonVariants({ size: "lg", variant: "outline" }),
                "border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white",
              )}
            >
              {text.myAppointments}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
