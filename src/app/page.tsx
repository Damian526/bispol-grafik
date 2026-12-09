import { GrafikApp } from "@/components/GrafikApp";
import { todayInZone } from "@/lib/dates";
import { describeSource, getSourcePath, isSourceChangeAllowed } from "@/lib/source";
import { loadCurrentWithStorage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function Page() {
  const today = todayInZone(process.env.BISPOL_TZ ?? "Europe/Warsaw");
  const canChangeSource = isSourceChangeAllowed();
  try {
    const { schedule, source } = await loadCurrentWithStorage();
    return (
      <GrafikApp
        initialSchedule={schedule}
        initialSource={source}
        initialError={null}
        today={today}
        canChangeSource={canChangeSource}
      />
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return (
      <GrafikApp
        initialSchedule={{}}
        initialSource={describeSource(getSourcePath())}
        initialError={message}
        today={today}
        canChangeSource={canChangeSource}
      />
    );
  }
}
