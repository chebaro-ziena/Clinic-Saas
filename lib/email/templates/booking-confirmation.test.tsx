import { render, toPlainText } from "@react-email/render";
import { describe, expect, it } from "vitest";
import { BookingConfirmationEmail } from "./booking-confirmation";

const props = {
  patientName: "Pat",
  clinicName: "Smile Clinic",
  serviceName: "Checkup",
  doctorName: "Dr Ziena",
  when: "Mon, Mar 1, 2027 09:00",
  timeZone: "Asia/Beirut",
  address: "Main St 1",
  phone: "+961 1 234 567",
};

describe("BookingConfirmationEmail", () => {
  it("renders the booking details in clinic time", async () => {
    const text = toPlainText(
      await render(<BookingConfirmationEmail {...props} />),
    );
    expect(text).toContain("Hi Pat");
    expect(text).toContain("Checkup");
    expect(text).toContain("Mon, Mar 1, 2027 09:00 (Asia/Beirut)");
    expect(text).toContain("Main St 1");
    expect(text).toContain("call the clinic at +961 1 234 567");
    expect(text).not.toContain("sign in at");
  });

  it("works without address and phone", async () => {
    const html = await render(
      <BookingConfirmationEmail {...props} address={null} phone={null} />,
    );
    expect(html).not.toContain("Where:");
    expect(html).toContain("contact the clinic");
  });

  it("links the portal and says when an appointment moved", async () => {
    const text = toPlainText(
      await render(
        <BookingConfirmationEmail
          {...props}
          manageUrl="https://app.test/portal"
          previousWhen="Sun, Feb 28, 2027 10:00"
        />,
      ),
    );
    expect(text).toContain("YOUR APPOINTMENT WAS MOVED");
    expect(text).toContain("moved from Sun, Feb 28, 2027 10:00");
    expect(text).toContain("sign in at https://app.test/portal");
  });
});
