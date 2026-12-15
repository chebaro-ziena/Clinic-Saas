import {
  Body,
  Button,
  Container,
  Heading,
  Html,
  Preview,
  Text,
} from "react-email";

export type PaymentFailedProps = { clinicName: string; billingUrl: string };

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

export const PaymentFailedEmail = ({
  clinicName,
  billingUrl,
}: PaymentFailedProps) => (
  <Html lang="en">
    <Preview>
      Your ClinicSaas payment for {clinicName} didn&apos;t go through
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "20px", margin: "0 0 16px" }}>
          Payment failed
        </Heading>
        <Text>
          We couldn&apos;t charge the card on file for{" "}
          <strong>{clinicName}</strong>. Stripe will retry automatically over
          the next few days. If every retry fails, the subscription ends and
          online booking stops.
        </Text>
        <Text>Update your payment method to avoid any interruption.</Text>
        <Button
          href={billingUrl}
          style={{
            backgroundColor: "#111111",
            borderRadius: "6px",
            color: "#ffffff",
            display: "inline-block",
            padding: "10px 16px",
          }}
        >
          Update payment method
        </Button>
      </Container>
    </Body>
  </Html>
);
