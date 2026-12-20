import { z } from "zod";
const title = z.string().trim().min(1).max(300);
const hhmm = z.iso.time({ precision: -1 });
const minutes = z.int().min(0).max(1440);
const day = z.iso.date();
const instant = z.int().positive().max(253402270000);
export const ProfileFields = z
  .object({
    name: title,
    mode: title,
    wake: hhmm,
    bed: hhmm,
    energy: z.int().min(1).max(5),
    recovery: minutes,
    weekdays: z.array(z.int().min(0).max(6)),
    dates: z.array(day),
    holds: z.array(z.object({ title, start: hhmm, minutes: minutes.min(1) })),
  })
  .refine((v) => v.wake !== v.bed, "Choose a different estimated bedtime");
export const Profile = ProfileFields.safeExtend({ id: z.uuid() });
export type Profile = z.infer<typeof Profile>;
export const placement = z.object({
  day,
  start: instant,
  minutes: minutes.min(1),
});
export type Placement = z.infer<typeof placement>;
export const calendarFields = {
  earliest: day.nullable().optional(),
  preferredDate: day.nullable().optional(),
  purpose: z.string().max(1000).optional(),
  slot: instant.nullable().optional(),
  travel: minutes.optional(),
  preparation: minutes.optional(),
  external: z
    .object({ provider: title, calendar: title, event: title })
    .optional(),
};
// Future adapters translate provider records to local proposals. Import never implies approval.
export interface ExternalCalendarSource {
  list(
    from: number,
    until: number,
  ): Promise<
    ReadonlyArray<{
      external: z.infer<typeof calendarFields.external>;
      title: string;
      start: number;
      end: number;
    }>
  >;
}
export const change = z.object({
  at: instant,
  scheduled: day.nullable(),
  fixed: instant.nullable(),
  slot: instant.nullable(),
  pref: minutes.min(1),
  title,
});
