import {
  Body,
  Button,
  Container,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "react-email";

export type NewBookingProps = {
  clinicName: string;
  patientName: string;
  patientEmail: string;
  patientPhone?: string | null;
  serviceName: string;
  /** Already formatted in the clinic timezone. */
  when: string;
  notes?: string | null;
  dashboardUrl: string;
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
const line = { margin: "4px 0" };

export const NewBookingEmail = ({
  clinicName,
  patientName,
  patientEmail,
  patientPhone,
  serviceName,
  when,
  notes,
  dashboardUrl,
}: NewBookingProps) => (
  <Html lang="en">
    <Preview>
      New booking: {patientName}, {serviceName}, {when}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "20px", margin: "0 0 16px" }}>
          New online booking at {clinicName}
        </Heading>
        <Section>
          <Text style={line}>
            <strong>When:</strong> {when}
          </Text>
          <Text style={line}>
            <strong>Service:</strong> {serviceName}
          </Text>
          <Text style={line}>
            <strong>Patient:</strong> {patientName} ({patientEmail}
            {patientPhone ? `, ${patientPhone}` : ""})
          </Text>
          {notes && (
            <Text style={line}>
              <strong>Notes:</strong> {notes}
            </Text>
          )}
        </Section>
        <Button
          href={dashboardUrl}
          style={{
            backgroundColor: "#111111",
            borderRadius: "6px",
            color: "#ffffff",
            display: "inline-block",
            marginTop: "16px",
            padding: "10px 16px",
          }}
        >
          Open appointments
        </Button>
      </Container>
    </Body>
  </Html>
);
