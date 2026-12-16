import { getMessages } from "@/lib/i18n/server";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ClinicSettingsForm } from "@/features/clinic/components/clinic-settings-form";
import { getClinicSettings } from "@/features/clinic/service";
import { appUrl } from "@/lib/app-url";
import { requirePermission } from "@/lib/auth/guards";
import { clinicDetailsSchema } from "@/lib/validation/clinic";

export default async function SettingsPage() {
  const member = await requirePermission("clinic.manage");
  const clinic = await getClinicSettings(member.clinicId);
  const { t } = await getMessages();
  const details = clinicDetailsSchema.partial().safeParse(clinic.details);
  const extra = details.success ? details.data : {};

  return (
    <>
      <PageHeader
        title={t.dash.settings.title}
        description={t.dash.settings.description}
      />
      <Card>
        <CardContent>
          <ClinicSettingsForm
            appUrl={appUrl()}
            clinic={{
              name: clinic.name,
              slug: clinic.slug,
              timezone: clinic.timezone,
              phone: clinic.phone,
              address: clinic.address,
              description: extra.description,
              website: extra.website,
              languages: extra.languages,
            }}
          />
        </CardContent>
      </Card>
    </>
  );
}
