"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { listTimeZones } from "@/lib/scheduling/timezone";

type TimezoneSelectProps = {
  id: string;
  name: string;
  /** Saved value. When empty, the browser's timezone is preselected. */
  defaultValue?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

const subscribe = () => () => {};
const getBrowserTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;
const getServerTimeZone = () => "UTC";

export const TimezoneSelect = ({
  defaultValue,
  ...props
}: TimezoneSelectProps) => {
  const timeZones = useMemo(() => listTimeZones(), []);
  const browserTimeZone = useSyncExternalStore(
    subscribe,
    getBrowserTimeZone,
    getServerTimeZone,
  );
  const selected = defaultValue || browserTimeZone;

  return (
    <NativeSelect
      key={selected}
      defaultValue={selected}
      className="w-full"
      {...props}
    >
      {timeZones.map((timeZone) => (
        <NativeSelectOption key={timeZone} value={timeZone}>
          {timeZone.replaceAll("_", " ")}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
};
