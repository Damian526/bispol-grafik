import { GrafikApp } from "@/components/GrafikApp";
import { todayIso } from "@/lib/dates";
import { loadCurrent, describeSource, getSourcePath } from "@/lib/source";

export const dynamic = "force-dynamic";

export default function Page() {
  const today = todayIso();
  try {
    const { schedule, source } = loadCurrent();
    return <GrafikApp initialSchedule={schedule} initialSource={source} initialError={null} today={today} />;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return (
      <GrafikApp
        initialSchedule={{}}
        initialSource={describeSource(getSourcePath())}
        initialError={message}
        today={today}
      />
    );
  }
}
