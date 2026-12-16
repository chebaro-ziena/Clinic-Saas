"use client";

import { useMessages } from "@/lib/i18n/client";
import { useTransition } from "react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { switchClinicAction } from "@/features/team/actions";

type ClinicSwitcherProps = {
  activeClinicId: string;
  clinics: { id: string; name: string }[];
};

export const ClinicSwitcher = ({
  activeClinicId,
  clinics,
}: ClinicSwitcherProps) => {
  const [pending, startTransition] = useTransition();
  const { t } = useMessages();
  return (
    <NativeSelect
      aria-label={t.dash.common.switchClinic}
      size="sm"
      value={activeClinicId}
      disabled={pending}
      onChange={(event) => {
        const clinicId = event.target.value;
        startTransition(() => switchClinicAction(clinicId));
      }}
    >
      {clinics.map((clinic) => (
        <NativeSelectOption key={clinic.id} value={clinic.id}>
          {clinic.name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
};
