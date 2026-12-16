import { getMessages } from "@/lib/i18n/server";
import { formatDateInZone } from "@/lib/scheduling/timezone";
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

export default async function TeamPage() {
  const member = await requirePermission("team.manage");
  const team = await listTeam(member.clinicId);
  const invitations = await listOpenInvitations(member.clinicId);
  const now = new Date();
  const { locale, t } = await getMessages();
  const tm = t.dash.team;

  return (
    <>
      <PageHeader title={tm.title} description={tm.description} />

      <Card>
        <CardHeader>
          <CardTitle>{tm.invite}</CardTitle>
          <CardDescription>{tm.inviteBody}</CardDescription>
        </CardHeader>
        <CardContent>
          <InviteForm />
        </CardContent>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">{tm.members}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.dash.common.name}</TableHead>
              <TableHead>{tm.joined}</TableHead>
              <TableHead className="text-end">{t.dash.common.role}</TableHead>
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
                        <span className="text-muted-foreground">
                          {" "}
                          {t.dash.common.you}
                        </span>
                      )}
                    </div>
                    {person.name && (
                      <div className="text-muted-foreground text-sm">
                        {person.email}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {formatDateInZone(
                      person.joinedAt,
                      member.clinic.timezone,
                      locale,
                    )}
                  </TableCell>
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
          <h2 className="font-semibold">{tm.pending}</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.dash.common.email}</TableHead>
                <TableHead>{t.dash.common.role}</TableHead>
                <TableHead>{tm.expires}</TableHead>
                <TableHead className="text-end">
                  {t.dash.common.actions}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.map((invite) => (
                <TableRow key={invite.id}>
                  <TableCell className="font-medium">{invite.email}</TableCell>
                  <TableCell>{t.dash.roles[invite.role]}</TableCell>
                  <TableCell>
                    {invite.expiresAt <= now ? (
                      <Badge variant="outline">{tm.expired}</Badge>
                    ) : (
                      formatDateInZone(
                        invite.expiresAt,
                        member.clinic.timezone,
                        locale,
                      )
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
