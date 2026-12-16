import {
  Body,
  Container,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "react-email";

export type BookingConfirmationProps = {
  patientName: string;
  clinicName: string;
  serviceName: string;
  doctorName: string;
  /** Already formatted in the clinic timezone. */
  when: string;
  timeZone: string;
  address?: string | null;
  phone?: string | null;
  /** Patient portal link, to cancel or reschedule online. */
  manageUrl?: string;
  /** Set when this confirms a moved appointment. */
  previousWhen?: string;
};

const body = {
  backgroundColor: "#f6f6f6",
  fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
};
const card = {
  backgroundColor: "#ffffff",
  borderRadius: "8px",
  margin: "32px auto",
  maxWidth: "480px",
  padding: "32px",
};
const muted = { color: "#666666", fontSize: "14px" };

export const BookingConfirmationEmail = ({
  patientName,
  clinicName,
  serviceName,
  doctorName,
  when,
  timeZone,
  address,
  phone,
  manageUrl,
  previousWhen,
}: BookingConfirmationProps) => (
  <Html lang="en">
    <Preview>
      Your {serviceName} at {clinicName} is booked for {when}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "22px", margin: "0 0 16px" }}>
          {previousWhen
            ? "Your appointment was moved"
            : "Your appointment is confirmed"}
        </Heading>
        <Text>Hi {patientName},</Text>
        <Text>
          {previousWhen ? (
            <>
              Your appointment at <strong>{clinicName}</strong> moved from{" "}
              {previousWhen} to the time below.
            </>
          ) : (
            <>
              Your appointment at <strong>{clinicName}</strong> is booked.
            </>
          )}
        </Text>
        <Section>
          <Text style={{ margin: "4px 0" }}>
            <strong>Service:</strong> {serviceName}
          </Text>
          <Text style={{ margin: "4px 0" }}>
            <strong>With:</strong> {doctorName}
          </Text>
          <Text style={{ margin: "4px 0" }}>
            <strong>When:</strong> {when} ({timeZone})
          </Text>
          {address && (
            <Text style={{ margin: "4px 0" }}>
              <strong>Where:</strong> {address}
            </Text>
          )}
        </Section>
        <Hr />
        <Text style={muted}>
          A calendar invite is attached.
          {manageUrl
            ? ` To cancel or reschedule, sign in at ${manageUrl} with this email address, up to 24 hours before.`
            : ""}
          {phone
            ? ` You can also call the clinic at ${phone}.`
            : " You can also contact the clinic."}
        </Text>
      </Container>
    </Body>
  </Html>
);
