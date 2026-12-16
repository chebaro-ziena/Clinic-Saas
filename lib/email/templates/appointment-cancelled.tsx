import {
  Body,
  Button,
  Container,
  Heading,
  Html,
  Preview,
  Text,
} from "react-email";

export type AppointmentCancelledProps = {
  patientName: string;
  clinicName: string;
  serviceName: string;
  /** Already formatted in the clinic timezone. */
  when: string;
  /** Who cancelled: the patient in the portal, or the clinic. */
  cancelledBy: "patient" | "clinic";
  rebookUrl: string;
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

export const AppointmentCancelledEmail = ({
  patientName,
  clinicName,
  serviceName,
  when,
  cancelledBy,
  rebookUrl,
  phone,
}: AppointmentCancelledProps) => (
  <Html lang="en">
    <Preview>
      Cancelled: {serviceName} at {clinicName}, {when}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "22px", margin: "0 0 16px" }}>
          Your appointment was cancelled
        </Heading>
        <Text>Hi {patientName},</Text>
        <Text>
          {cancelledBy === "patient"
            ? `As you asked, your ${serviceName} at ${clinicName} on ${when} is cancelled.`
            : `${clinicName} cancelled your ${serviceName} on ${when}.`}
          {cancelledBy === "clinic" && phone
            ? ` Questions? Call them at ${phone}.`
            : ""}
        </Text>
        <Button
          href={rebookUrl}
          style={{
            backgroundColor: "#111111",
            borderRadius: "6px",
            color: "#ffffff",
            display: "inline-block",
            padding: "10px 16px",
          }}
        >
          Book a new time
        </Button>
      </Container>
    </Body>
  </Html>
);
