import {
  Body,
  Button,
  Container,
  Heading,
  Html,
  Preview,
  Text,
} from "react-email";

export type PatientChangeProps = {
  clinicName: string;
  patientName: string;
  serviceName: string;
  kind: "cancelled" | "rescheduled";
  /** The (new) time, formatted in the clinic timezone. */
  when: string;
  previousWhen?: string;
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

/** To clinic owners when a patient cancels or reschedules online. */
export const PatientChangeEmail = ({
  clinicName,
  patientName,
  serviceName,
  kind,
  when,
  previousWhen,
  dashboardUrl,
}: PatientChangeProps) => (
  <Html lang="en">
    <Preview>
      {patientName} {kind} their {serviceName}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "20px", margin: "0 0 16px" }}>
          {kind === "cancelled" ? "Appointment cancelled" : "Appointment moved"}
        </Heading>
        <Text>
          {kind === "cancelled"
            ? `${patientName} cancelled their ${serviceName} on ${when} at ${clinicName}. The time is free again.`
            : `${patientName} moved their ${serviceName} at ${clinicName} from ${previousWhen ?? "the old time"} to ${when}.`}
        </Text>
        <Button
          href={dashboardUrl}
          style={{
            backgroundColor: "#111111",
            borderRadius: "6px",
            color: "#ffffff",
            display: "inline-block",
            padding: "10px 16px",
          }}
        >
          Open the calendar
        </Button>
      </Container>
    </Body>
  </Html>
);
