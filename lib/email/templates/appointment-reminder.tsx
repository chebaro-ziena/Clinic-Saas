import {
  Body,
  Button,
  Container,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "react-email";

export type AppointmentReminderProps = {
  patientName: string;
  clinicName: string;
  serviceName: string;
  doctorName: string;
  /** Already formatted in the clinic timezone. */
  when: string;
  timeZone: string;
  address?: string | null;
  phone?: string | null;
  manageUrl: string;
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

export const AppointmentReminderEmail = ({
  patientName,
  clinicName,
  serviceName,
  doctorName,
  when,
  timeZone,
  address,
  phone,
  manageUrl,
}: AppointmentReminderProps) => (
  <Html lang="en">
    <Preview>
      Reminder: {serviceName} at {clinicName}, {when}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "22px", margin: "0 0 16px" }}>
          See you tomorrow
        </Heading>
        <Text>Hi {patientName},</Text>
        <Text>
          This is a reminder of your appointment at{" "}
          <strong>{clinicName}</strong>.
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
        <Button
          href={manageUrl}
          style={{
            backgroundColor: "#111111",
            borderRadius: "6px",
            color: "#ffffff",
            display: "inline-block",
            padding: "10px 16px",
          }}
        >
          View my appointments
        </Button>
        <Hr />
        <Text style={muted}>
          {phone
            ? `Can't make it? Please call the clinic at ${phone}.`
            : "Can't make it? Please contact the clinic."}
        </Text>
      </Container>
    </Body>
  </Html>
);
