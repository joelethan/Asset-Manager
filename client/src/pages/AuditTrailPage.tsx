import { AppLayout } from "@/components/layout/AppLayout";
import { AuditTrail } from "@/components/audit/AuditTrail";
import { useCurrentRole } from "@/context/TenantContext";

/** School Admins: everyone's activity in their school. Atom support: every school. */
export default function AuditTrailPage() {
  const role = useCurrentRole();
  const support = role === "SUPER_ADMIN";
  return (
    <AppLayout
      title="Audit trail"
      description={support ? "Who did what, in every school." : "Who did what in your school, including Atom support."}
      breadcrumbs={[{ label: "Audit trail" }]}
    >
      <AuditTrail scope={support ? "all" : "school"} showPeopleFilter showSchoolFilter={support} />
    </AppLayout>
  );
}
