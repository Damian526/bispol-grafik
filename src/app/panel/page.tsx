import type { Metadata } from "next";
import { Panel } from "@/components/Panel";
import { todayInZone } from "@/lib/dates";
import { saveStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel — Grafik zmian Bispol",
};

export default function PanelPage() {
  const { canSave, needsPassword, reason } = saveStatus();
  return (
    <Panel
      today={todayInZone(process.env.BISPOL_TZ ?? "Europe/Warsaw")}
      canSave={canSave}
      needsPassword={needsPassword}
      disabledReason={reason}
    />
  );
}
