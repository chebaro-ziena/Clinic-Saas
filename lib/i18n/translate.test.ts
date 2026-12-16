import { describe, expect, it } from "vitest";
import { errorState, successState } from "@/lib/actions/action-state";
import {
  messagesFor,
  translateMessage,
  translateState,
  untranslatedMessages,
} from "./translate";

describe("translateState", () => {
  it("translates the message and field errors, keeping submitted values", () => {
    const form = new FormData();
    form.set("email", "bad");
    const state = errorState("Please fix the highlighted fields.", {
      fieldErrors: { email: ["Enter a valid email."] },
      formData: form,
    });
    const translated = translateState(state, "ar");
    expect(translated).toMatchObject({
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { email: ["أدخل بريداً إلكترونياً صحيحاً."] },
      values: { email: "bad" },
    });
  });

  it("leaves English and unknown messages as they are", () => {
    const state = successState(
      "Appointment cancelled. The clinic has been told.",
    );
    expect(translateState(state, "en")).toEqual(state);
    expect(translateMessage("Something new.", "ar")).toBe("Something new.");
  });
});

describe("dictionaries", () => {
  it("cover every server message patients can see", () => {
    expect(
      untranslatedMessages([
        "Please fix the highlighted fields.",
        "Sorry, that time was just taken. Please pick another slot.",
        "This clinic isn't taking online bookings right now.",
        "It's less than 24 hours until this appointment. Please call the clinic to change it.",
      ]),
    ).toEqual([]);
  });

  it("interpolate values in both languages", () => {
    expect(messagesFor("en").portal.moveTo("Mon 09:00")).toBe(
      "Move to Mon 09:00",
    );
    expect(messagesFor("ar").portal.moveTo("Mon 09:00")).toContain("Mon 09:00");
  });
});
