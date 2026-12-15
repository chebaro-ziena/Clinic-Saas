import {
  Body,
  Button,
  Container,
  Heading,
  Html,
  Preview,
  Text,
} from "react-email";

export type TeamInviteProps = {
  clinicName: string;
  inviterName: string;
  roleLabel: string;
  acceptUrl: string;
  expiresInDays: number;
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

export const TeamInviteEmail = ({
  clinicName,
  inviterName,
  roleLabel,
  acceptUrl,
  expiresInDays,
}: TeamInviteProps) => (
  <Html lang="en">
    <Preview>
      {inviterName} invited you to join {clinicName}
    </Preview>
    <Body style={body}>
      <Container style={card}>
        <Heading as="h1" style={{ fontSize: "20px", margin: "0 0 16px" }}>
          Join {clinicName} on ClinicSaas
        </Heading>
        <Text>
          {inviterName} invited you to join <strong>{clinicName}</strong> as{" "}
          <strong>{roleLabel.toLowerCase()}</strong>.
        </Text>
        <Button
          href={acceptUrl}
          style={{
            backgroundColor: "#111111",
            borderRadius: "6px",
            color: "#ffffff",
            display: "inline-block",
            padding: "10px 16px",
          }}
        >
          Accept invitation
        </Button>
        <Text style={{ color: "#666666", fontSize: "14px" }}>
          Sign in with this email address to accept. The link expires in{" "}
          {expiresInDays} days. If you weren&apos;t expecting this, you can
          ignore it.
        </Text>
      </Container>
    </Body>
  </Html>
);
