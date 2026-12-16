import { describe, expect, it } from "vitest";
import {
  can,
  canManageAppointment,
  canManageSchedule,
  manageableDoctorIds,
  type Actor,
} from "./permissions";

const owner: Actor = { role: "OWNER", doctorId: "doc-owner" };
const staff: Actor = { role: "STAFF", doctorId: null };
const doctor: Actor = { role: "DOCTOR", doctorId: "doc-a" };
const doctorWithoutProfile: Actor = { role: "DOCTOR", doctorId: null };

describe("can", () => {
  it("gives owners everything", () => {
    expect(can("OWNER", "team.manage")).toBe(true);
    expect(can("OWNER", "clinic.manage")).toBe(true);
  });

  it("keeps settings and the team owner-only", () => {
    for (const role of ["STAFF", "DOCTOR"] as const) {
      expect(can(role, "team.manage")).toBe(false);
      expect(can(role, "clinic.manage")).toBe(false);
      expect(can(role, "doctors.manage")).toBe(false);
      expect(can(role, "audit.view")).toBe(false);
    }
  });

  it("shows clinic-wide analytics to owners and staff, not doctors", () => {
    expect(can("OWNER", "analytics.view")).toBe(true);
    expect(can("STAFF", "analytics.view")).toBe(true);
    expect(can("DOCTOR", "analytics.view")).toBe(false);
  });

  it("lets staff run the front desk but not doctors' services", () => {
    expect(can("STAFF", "services.manage")).toBe(true);
    expect(can("STAFF", "appointments.manageAll")).toBe(true);
    expect(can("DOCTOR", "services.manage")).toBe(false);
    expect(can("DOCTOR", "appointments.manageAll")).toBe(false);
  });

  it("lets everyone see the calendar and patients", () => {
    for (const role of ["OWNER", "STAFF", "DOCTOR"] as const) {
      expect(can(role, "appointments.view")).toBe(true);
      expect(can(role, "patients.view")).toBe(true);
    }
  });
});

describe("doctor-scoped checks", () => {
  it("lets doctors manage only their own schedule and appointments", () => {
    expect(canManageSchedule(doctor, "doc-a")).toBe(true);
    expect(canManageSchedule(doctor, "doc-b")).toBe(false);
    expect(canManageAppointment(doctor, "doc-a")).toBe(true);
    expect(canManageAppointment(doctor, "doc-b")).toBe(false);
  });

  it("never matches a doctor without a profile", () => {
    expect(canManageSchedule(doctorWithoutProfile, "doc-a")).toBe(false);
  });

  it("lets owners and staff manage every doctor", () => {
    for (const actor of [owner, staff]) {
      expect(canManageSchedule(actor, "doc-b")).toBe(true);
      expect(canManageAppointment(actor, "doc-b")).toBe(true);
    }
  });

  it("filters manageable doctors", () => {
    expect(manageableDoctorIds(doctor, ["doc-a", "doc-b"])).toEqual(["doc-a"]);
    expect(manageableDoctorIds(staff, ["doc-a", "doc-b"])).toEqual([
      "doc-a",
      "doc-b",
    ]);
  });
});
