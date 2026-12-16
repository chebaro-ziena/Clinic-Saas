import { getMessages } from "@/lib/i18n/server";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createServiceAction } from "@/features/services/actions";
import { ServiceDialog } from "@/features/services/components/service-dialog";
import {
  ServiceActiveSwitch,
  ServiceRowActions,
} from "@/features/services/components/service-row-actions";
import { formatPrice } from "@/features/services/schemas";
import { listServices } from "@/features/services/service";
import { requirePermission } from "@/lib/auth/guards";

export default async function ServicesPage() {
  const member = await requirePermission("services.manage");
  const services = await listServices(member.clinicId);
  const { t } = await getMessages();
  const sv = t.dash.services;

  return (
    <>
      <PageHeader
        title={sv.title}
        description={sv.description}
        actions={
          <ServiceDialog
            title={sv.newTitle}
            description={sv.newDescription}
            trigger={
              <Button>
                <PlusIcon /> {sv.add}
              </Button>
            }
            action={createServiceAction}
            submitLabel={sv.add}
          />
        }
      />
      {services.length === 0 ? (
        <div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
          {sv.empty}
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{sv.service}</TableHead>
                <TableHead className="text-end">{sv.duration}</TableHead>
                <TableHead className="text-end">{sv.price}</TableHead>
                <TableHead>{sv.bookable}</TableHead>
                <TableHead className="sr-only">
                  {t.dash.common.actions}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((service) => {
                const values = {
                  name: service.name,
                  description: service.description,
                  durationMinutes: service.durationMinutes,
                  priceCents: service.priceCents,
                  active: service.active,
                };
                return (
                  <TableRow key={service.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium">{service.name}</span>
                        {service.description && (
                          <span className="text-muted-foreground line-clamp-1 text-sm">
                            {service.description}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {t.dash.common.minutes(service.durationMinutes)}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {service.priceCents === 0 ? (
                        <Badge variant="secondary">{t.dash.common.free}</Badge>
                      ) : (
                        formatPrice(service.priceCents)
                      )}
                    </TableCell>
                    <TableCell>
                      <ServiceActiveSwitch
                        serviceId={service.id}
                        service={values}
                      />
                    </TableCell>
                    <TableCell>
                      <ServiceRowActions
                        serviceId={service.id}
                        service={values}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
