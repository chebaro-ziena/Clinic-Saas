import type { AppointmentStatus } from "@/lib/generated/prisma/enums";

import { dashboardEn } from "./dashboard-en";

/** A server message built from a template, matched by pattern. */
export type MessagePattern = {
  pattern: RegExp;
  translate: (match: RegExpMatchArray) => string;
};

const errors: Record<string, string> = {};
const errorPatterns: MessagePattern[] = [];

/**
 * English UI text, and the shape every other language must match
 * (`Messages`). Functions take the values they interpolate.
 */
export const en = {
  meta: {
    title: "ClinicSaas",
    description: "Online appointment booking for clinics",
    bookTitle: (clinic: string) => `Book an appointment, ${clinic}`,
    bookDescription: (clinic: string, doctors: string) =>
      doctors
        ? `Book online at ${clinic} with ${doctors}. Pick a service and a free time.`
        : `Book online at ${clinic}. Pick a service and a free time.`,
    clinicNotFound: "Clinic not found",
    booked: "Booking confirmed",
    portal: "My appointments",
    reschedule: "Reschedule appointment",
  },
  common: {
    language: "Language",
    signOut: "Sign out",
    goHome: "Go home",
    tryAgain: "Try again",
    errorTitle: "Something went wrong",
    errorBody: "Please try again. If the problem continues, contact support.",
    minutes: (count: number) => `${count} min`,
  },
  status: {
    PENDING: "Pending",
    CONFIRMED: "Confirmed",
    COMPLETED: "Completed",
    NO_SHOW: "No-show",
    CANCELLED: "Cancelled",
  } satisfies Record<AppointmentStatus, string>,
  nav: {
    label: "Dashboard",
    overview: "Overview",
    appointments: "Appointments",
    analytics: "Analytics",
    patients: "Patients",
    doctors: "Doctors",
    services: "Services",
    availability: "Availability",
    team: "Team",
    billing: "Billing",
    settings: "Settings",
    audit: "Audit log",
  },
  home: {
    title: "Online booking for your clinic",
    lead: "Publish your availability and let patients book open appointments in seconds.",
    cta: "Get started",
    myAppointments: "My appointments",
    scrollHint: "Scroll to explore",
    showcaseLabel: "How ClinicSaas works",
    steps: [
      {
        title: "A calm front desk",
        body: "Patients book open slots online, day or night, so your reception can focus on the people in the room.",
        alt: "A modern clinic reception with a marble desk and a waiting area",
      },
      {
        title: "Your whole day at a glance",
        body: "Every doctor's schedule, appointment status and patient history in one dashboard.",
        alt: "A laptop showing the ClinicSaas patient schedule dashboard",
      },
      {
        title: "Know how your clinic is doing",
        body: "Bookings, cancellations and busy hours, so you can plan staff and hours with confidence.",
        alt: "A printed clinic performance analytics report",
      },
    ],
    finalTitle: "Ready when you are",
    finalLead: "Start a free 14-day trial. No card needed.",
    signIn: "Sign in",
  },
  signIn: {
    title: "Sign in",
    description: "Clinics manage their schedule; patients see their bookings.",
    email: "Email",
    magicLink: "Send magic link",
    google: "Continue with Google",
    noProvider:
      "No sign-in provider configured. Set AUTH_GOOGLE_* or AUTH_RESEND_KEY in .env.",
  },
  booking: {
    notAccepting:
      "This clinic isn't taking online bookings right now. Please contact the clinic directly.",
    noServices: "This clinic has no services open for online booking yet.",
    chooseService: "Choose a service",
    chooseDoctor: "Choose a doctor",
    pickTime: "Pick a day and time",
    yourDetails: "Your details",
    timezoneNote: (timeZone: string) =>
      `Times are shown in the clinic's timezone (${timeZone}).`,
    days: "Days",
    noTimes: (date: string) => `No free times on ${date}. Try another day.`,
    freeTimes: (date: string) => `Free times on ${date}`,
    summary: (service: string, doctor: string, when: string) =>
      `${service} with ${doctor}, ${when}`,
    form: {
      name: "Full name",
      email: "Email",
      phone: "Phone (optional)",
      notes: "Anything the clinic should know? (optional)",
      submit: "Confirm booking",
      pending: "Booking…",
    },
    loadError: "We couldn't load the booking page. Please try again.",
    notFoundTitle: "Clinic not found",
    notFoundBody: "Check the booking link you received from your clinic.",
  },
  booked: {
    title: "You're booked",
    description: "We sent a confirmation with a calendar invite to your email.",
    clinic: "Clinic",
    service: "Service",
    with: "With",
    when: "When",
    where: "Where",
    changeBefore: "Need to change it? Sign in to",
    changeLink: "My appointments",
    changeAfter: (hours: number) =>
      `with the email you booked with to cancel or reschedule, up to ${hours} hours before.`,
    again: "Book another appointment",
  },
  portal: {
    title: "My appointments",
    description: (email: string, hours: number) =>
      `Appointments booked with ${email}. You can cancel or reschedule online until ${hours} hours before; after that, please call the clinic.`,
    moved: "Your appointment was moved. We emailed you the new time.",
    upcoming: "Upcoming",
    noUpcoming: (email: string) =>
      `No upcoming appointments. Appointments show up here when you book with ${email}.`,
    past: "Past and cancelled",
    reschedule: "Reschedule",
    bookAgain: "Book again",
    cancel: "Cancel",
    cancelling: "Cancelling…",
    cancelConfirm: (label: string) => `Cancel ${label}? This can't be undone.`,
    cancelLabel: (service: string, when: string) => `${service} on ${when}`,
    back: "Back to my appointments",
    rescheduleTitle: (service: string) => `Reschedule ${service}`,
    rescheduleNow: (when: string, doctor: string, clinic: string, tz: string) =>
      `Now: ${when} with ${doctor} at ${clinic}. Times are in ${tz}.`,
    noTimesDay: "No free times on this day. Try another one.",
    times: "Times",
    moveTo: (when: string) => `Move to ${when}`,
    moving: "Moving…",
    loadError: "We couldn't load your appointments. Please try again.",
  },
  /**
   * Server messages (Zod and domain errors) are written in English in the
   * code. Other languages translate them by their English text; anything
   * not listed is shown as is.
   */
  errors,
  errorPatterns,
  dash: dashboardEn,
};

export type Messages = typeof en;
