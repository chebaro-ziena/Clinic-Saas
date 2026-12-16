"use client";

import { useLocalizedActionState, useMessages } from "@/lib/i18n/client";
import { translateMessage } from "@/lib/i18n/translate";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useActionToast } from "@/hooks/use-action-toast";
import { idleState } from "@/lib/actions/action-state";
import {
  findScheduleProblem,
  WEEKDAY_LABELS,
  type TimeInterval,
  type Weekday,
  type WeeklySchedule,
} from "@/lib/scheduling/availability";
import { minutesToTime, timeToMinutes } from "@/lib/scheduling/time";
import { saveWeeklyScheduleAction } from "../actions";

/** Monday-first display order. */
const DISPLAY_ORDER: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const DEFAULT_INTERVAL: TimeInterval = {
  startMinute: 9 * 60,
  endMinute: 17 * 60,
};

const nextInterval = (intervals: TimeInterval[]): TimeInterval => {
  const last = intervals.at(-1);
  if (!last) return DEFAULT_INTERVAL;
  const startMinute = Math.min(last.endMinute + 60, 23 * 60);
  return { startMinute, endMinute: Math.min(startMinute + 60, 24 * 60 - 1) };
};

const toInputTime = (minutes: number) =>
  minutes >= 1440 ? "23:59" : minutesToTime(minutes);

type WeeklyScheduleEditorProps = {
  doctorId: string;
  initialSchedule: WeeklySchedule;
};

export const WeeklyScheduleEditor = ({
  doctorId,
  initialSchedule,
}: WeeklyScheduleEditorProps) => {
  const [schedule, setSchedule] = useState(initialSchedule);
  const [state, formAction] = useLocalizedActionState(
    saveWeeklyScheduleAction,
    idleState,
  );
  const { locale, t } = useMessages();
  const a = t.dash.availability;
  useActionToast(state);

  const englishProblem = findScheduleProblem(schedule);
  const problem =
    englishProblem === null ? null : translateMessage(englishProblem, locale);

  const updateDay = (weekday: Weekday, intervals: TimeInterval[]) =>
    setSchedule((current) => ({ ...current, [weekday]: intervals }));

  const updateTime = (
    weekday: Weekday,
    index: number,
    field: keyof TimeInterval,
    value: string,
  ) => {
    if (!/^\d{2}:\d{2}$/.test(value)) return;
    updateDay(
      weekday,
      schedule[weekday].map((interval, position) =>
        position === index
          ? { ...interval, [field]: timeToMinutes(value) }
          : interval,
      ),
    );
  };

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="doctorId" value={doctorId} />
      <input type="hidden" name="schedule" value={JSON.stringify(schedule)} />
      <ul className="divide-border flex flex-col divide-y rounded-lg border">
        {DISPLAY_ORDER.map((weekday) => {
          const intervals = schedule[weekday];
          const open = intervals.length > 0;
          const label = t.dash.weekdays[weekday] ?? WEEKDAY_LABELS[weekday];
          return (
            <li
              key={weekday}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start"
            >
              <div className="flex w-40 items-center gap-3 pt-1.5">
                <Switch
                  id={`day-${weekday}`}
                  checked={open}
                  aria-label={a.dayOpen(label)}
                  onCheckedChange={(checked) =>
                    updateDay(weekday, checked ? [DEFAULT_INTERVAL] : [])
                  }
                />
                <label
                  htmlFor={`day-${weekday}`}
                  className="text-sm font-medium"
                >
                  {label}
                </label>
              </div>
              <div className="flex flex-1 flex-col gap-2">
                {!open && (
                  <p className="text-muted-foreground pt-1.5 text-sm">
                    {a.closed}
                  </p>
                )}
                {intervals.map((interval, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      type="time"
                      aria-label={a.start(label, index + 1)}
                      className="w-32"
                      value={toInputTime(interval.startMinute)}
                      onChange={(event) =>
                        updateTime(
                          weekday,
                          index,
                          "startMinute",
                          event.target.value,
                        )
                      }
                    />
                    <span className="text-muted-foreground text-sm">
                      {a.to}
                    </span>
                    <Input
                      type="time"
                      aria-label={a.end(label, index + 1)}
                      className="w-32"
                      value={toInputTime(interval.endMinute)}
                      onChange={(event) =>
                        updateTime(
                          weekday,
                          index,
                          "endMinute",
                          event.target.value,
                        )
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={a.removeHours(label, index + 1)}
                      onClick={() =>
                        updateDay(
                          weekday,
                          intervals.filter((_, position) => position !== index),
                        )
                      }
                    >
                      <XIcon />
                    </Button>
                  </div>
                ))}
                {open && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="self-start"
                    onClick={() =>
                      updateDay(weekday, [
                        ...intervals,
                        nextInterval(intervals),
                      ])
                    }
                  >
                    <PlusIcon /> {a.addHours}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {problem && (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      )}
      <div>
        <SubmitButton
          disabled={problem !== null}
          pendingLabel={t.dash.common.saving}
        >
          {a.saveHours}
        </SubmitButton>
      </div>
    </form>
  );
};
