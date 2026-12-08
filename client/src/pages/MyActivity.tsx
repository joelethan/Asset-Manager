import { AppLayout } from "@/components/layout/AppLayout";
import { AuditTrail } from "@/components/audit/AuditTrail";

/** Everyone: what you've done in Atom (changes, downloads, viewing student details). */
export default function MyActivity() {
  return (
    <AppLayout title="My activity" description="Everything you've changed, downloaded or looked up in Atom." breadcrumbs={[{ label: "My activity" }]}>
      <AuditTrail scope="mine" />
    </AppLayout>
  );
}
