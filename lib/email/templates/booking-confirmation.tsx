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
}: BookingConfirmationProps) => (
  <Html lang="en">
    <Preview>
      Your {serviceName} at {clinicName} is booked for {when}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "22px", margin: "0 0 16px" }}>
          Your appointment is confirmed
        </Heading>
        <Text>Hi {patientName},</Text>
        <Text>
          Your appointment at <strong>{clinicName}</strong> is booked.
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
          {phone
            ? ` To change or cancel, call the clinic at ${phone}.`
            : " To change or cancel, contact the clinic."}
        </Text>
      </Container>
    </Body>
  </Html>
);
