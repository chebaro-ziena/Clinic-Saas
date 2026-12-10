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
import { requireClinicMember } from "@/lib/auth/guards";

export default async function ServicesPage() {
  const member = await requireClinicMember(["OWNER", "STAFF"]);
  const services = await listServices(member.clinicId);

  return (
    <>
      <PageHeader
        title="Services"
        description="What patients can book, how long it takes and what it costs."
        actions={
          <ServiceDialog
            title="New service"
            description="Patients pick a service when they book."
            trigger={
              <Button>
                <PlusIcon /> Add service
              </Button>
            }
            action={createServiceAction}
            submitLabel="Add service"
          />
        }
      />
      {services.length === 0 ? (
        <div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
          No services yet. Add your first one, e.g. &quot;Consultation, 30
          min&quot;.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Bookable</TableHead>
                <TableHead className="sr-only">Actions</TableHead>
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
                    <TableCell className="text-right tabular-nums">
                      {service.durationMinutes} min
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {service.priceCents === 0 ? (
                        <Badge variant="secondary">Free</Badge>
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
