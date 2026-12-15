import { format } from "date-fns";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InviteForm } from "@/features/team/components/invite-form";
import {
  InvitationActions,
  MemberActions,
} from "@/features/team/components/member-actions";
import { listOpenInvitations, listTeam } from "@/features/team/service";
import { requirePermission } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/permissions";

export default async function TeamPage() {
  const member = await requirePermission("team.manage");
  const team = await listTeam(member.clinicId);
  const invitations = await listOpenInvitations(member.clinicId);
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Team"
        description="Who can sign in to this clinic and what they can do."
      />

      <Card>
        <CardHeader>
          <CardTitle>Invite someone</CardTitle>
          <CardDescription>
            They get an email with a link that works for 7 days. Doctors get
            their own profile and calendar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InviteForm />
        </CardContent>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Members</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Role</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {team.map((person) => {
              const label = person.name ?? person.email;
              const isSelf = person.userId === member.userId;
              return (
                <TableRow key={person.membershipId}>
                  <TableCell>
                    <div className="font-medium">
                      {label}
                      {isSelf && (
                        <span className="text-muted-foreground"> (you)</span>
                      )}
                    </div>
                    {person.name && (
                      <div className="text-muted-foreground text-sm">
                        {person.email}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>{format(person.joinedAt, "d MMM yyyy")}</TableCell>
                  <TableCell>
                    <MemberActions
                      membershipId={person.membershipId}
                      name={label}
                      role={person.role}
                      isSelf={isSelf}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>

      {invitations.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Pending invitations</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invite) => (
                <TableRow key={invite.id}>
                  <TableCell className="font-medium">{invite.email}</TableCell>
                  <TableCell>{ROLE_LABELS[invite.role]}</TableCell>
                  <TableCell>
                    {invite.expiresAt <= now ? (
                      <Badge variant="outline">Expired</Badge>
                    ) : (
                      format(invite.expiresAt, "d MMM yyyy")
                    )}
                  </TableCell>
                  <TableCell>
                    <InvitationActions
                      invitationId={invite.id}
                      email={invite.email}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      )}
    </>
  );
}
