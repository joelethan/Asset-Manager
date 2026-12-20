import { TooltipProvider } from "@/components/ui/tooltip";
import { ProfileProvider, useProfile } from "@/context/ProfileContext";
import { TenantProvider, useBillingEnabled } from "@/context/TenantContext";
import VerifyEmail from "@/pages/VerifyEmail";
import AcademicStructure from "@/pages/AcademicStructure";
import Classes from "@/pages/Classes";
import CreateSchool from "@/pages/CreateSchool";
import Dashboard from "@/pages/Dashboard";
import ForgotPassword from "@/pages/ForgotPassword";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ResetPassword from "@/pages/ResetPassword";
import Schools from "@/pages/Schools";
import Students from "@/pages/Students";
import Subjects from "@/pages/Subjects";
import Teachers from "@/pages/Teachers";
import { QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { Redirect, Route, Switch, Router as WouterRouter } from "wouter";
import { getPostAuthRedirect } from "./lib/auth-flow";
import { getFallbackRoute } from "./lib/route-fallback";
import { queryClient } from "./lib/queryClient";
import ComingSoon from "./pages/ComingSoon";
import FeeSetup from "./pages/Billing/FeeSetup";
import InvoiceDetail from "./pages/Billing/InvoiceDetail";
import Invoices from "./pages/Billing/Invoices";
import BillingOverview from "./pages/Billing/BillingOverview";
import Payments from "./pages/Billing/Payments";
import Receipt from "./pages/Billing/Receipt";
import Guardians from "./pages/Guardians";
import DeletedAccounts from "./pages/DeletedAccounts";
import PlatformSubscriptions from "./pages/PlatformSubscriptions";
import PlatformActivity from "./pages/PlatformActivity";
import PlanUsage from "./pages/PlanUsage";
import SchoolProfile from "./pages/SchoolProfile";
import Promotions from "./pages/Promotions";
import MyActivity from "./pages/MyActivity";
import StaffChat from "./pages/StaffChat";
import AuditTrailPage from "./pages/AuditTrailPage";
import ResultsManagement from "./pages/ResultsManagement";
import Attendance from "./pages/Attendance";
import SystemUsers from "./pages/SystemUsers";
import Signups from "./pages/Support/Signups";

function RootRedirect() {
  const { isAuthenticated, initialized, profile } = useProfile();
  if (!initialized) return null;
  // Visitors see the landing page; signed-in users go straight to their workspace
  return isAuthenticated ? <Redirect to={getPostAuthRedirect(profile)} /> : <Landing />;
}

function PublicRoute({ component: Component }: { component: React.ComponentType }) {
  const { isAuthenticated, initialized, profile } = useProfile();
  if (!initialized) return null;
  if (isAuthenticated) return <Redirect to={getPostAuthRedirect(profile)} />;
  return <Component />;
}

function CatchAllRedirect() {
  const { isAuthenticated, initialized, profile } = useProfile();
  if (!initialized) return null;

  return (
    <Redirect
      to={getFallbackRoute({
        isAuthenticated,
        hasMemberships: !!profile?.memberships?.length,
      })}
    />
  );
}

function AppRouter() {
  const { isAuthenticated, profile } = useProfile();
  const SHOW_BILLING = useBillingEnabled();
  const hasMemberships = !!profile?.memberships?.length;

  return (
    <WouterRouter>
      <Switch>
        <Route path="/" component={RootRedirect} />

        {/* Public routes - redirect to dashboard if already authenticated */}
        <Route path="/login">
          <PublicRoute component={Login} />
        </Route>
        <Route path="/register">
          <PublicRoute component={Register} />
        </Route>
        <Route path="/forgot-password">
          <PublicRoute component={ForgotPassword} />
        </Route>

        {/* The email verification link lands here, logged in or not */}
        <Route path="/verify-email" component={VerifyEmail} />

        {/* Any logged-in user can change their password; logged-out users fall through to /login */}
        {isAuthenticated && <Route path="/reset-password" component={ResetPassword} />}

        {/* If authenticated but does not belong to any school, show only Create School + Settings */}
        {isAuthenticated && !hasMemberships && (
          <>
            <Route path="/schools-create" component={CreateSchool} />
            {/* <Route path="/settings" component={Settings} /> */}
          </>
        )}

        {/* Protected routes - only when authenticated and has at least one school membership */}
        {isAuthenticated && hasMemberships && (
          <>
            <Route path="/dashboard" component={Dashboard} />
            <Route path="/academic-structure" component={AcademicStructure} />
            <Route path="/schools" component={Schools} />
            <Route path="/students" component={Students} />
            <Route path="/teachers" component={Teachers} />
            <Route path="/classes" component={Classes} />
            <Route path="/attendance" component={Attendance} />
            <Route path="/results" component={ResultsManagement} />
            <Route path="/subjects" component={Subjects} />
            <Route path="/guardians" component={Guardians} />
            <Route path="/system-users" component={SystemUsers} />
            <Route path="/support/signups" component={Signups} />
            <Route path="/deleted-accounts" component={DeletedAccounts} />
            <Route path="/platform/subscriptions" component={PlatformSubscriptions} />
            <Route path="/platform/activity" component={PlatformActivity} />
            <Route path="/plan" component={PlanUsage} />
            <Route path="/school-profile" component={SchoolProfile} />
            <Route path="/promotions" component={Promotions} />
            <Route path="/my-activity" component={MyActivity} />
            <Route path="/chat" component={StaffChat} />
            <Route path="/audit-trail" component={AuditTrailPage} />
            {SHOW_BILLING && <Route path="/billing" component={BillingOverview} />}
            {SHOW_BILLING && <Route path="/billing/setup" component={FeeSetup} />}
            {SHOW_BILLING && <Route path="/billing/invoices" component={Invoices} />}
            {SHOW_BILLING && <Route path="/billing/invoices/:id" component={InvoiceDetail} />}
            {SHOW_BILLING && <Route path="/billing/payments" component={Payments} />}
            {SHOW_BILLING && <Route path="/billing/receipts/:id" component={Receipt} />}
            <Route path="/coming-soon" component={ComingSoon} />
            {/* <Route path="/report-cards" component={ReportCards} /> */}
            {/* <Route path="/settings" component={Settings} /> */}
          </>
        )}

        {/* Catch-all for unrecognized routes */}
        <Route component={CatchAllRedirect} />
      </Switch>
    </WouterRouter>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ProfileProvider>
        <TenantProvider>
          <TooltipProvider delayDuration={0}>
            {/* <Toaster /> */}
            <AppRouter />
          </TooltipProvider>
        </TenantProvider>
      </ProfileProvider>
    </QueryClientProvider>
  );
}

export default App;


//  - All Students: Shows new students who haven't registered in any classes yet (For allocation).
//  - Classes > Classroom Enrollments: Shows students who are registered per class. By promotion or otherwise.
//           - As they report, they can be moved to the "Enrolled" section of the class,
//              which indicates they are actively enrolled in that class for the term.
//  - Students > Student Profile: Shows detailed information about a specific student.


//  - Let us add an extra Tab for 'Student Uploads'. [150-153: students.tsx]
//  - This should have both downloading a template & uploading the filled template.



// Generate a React + Tailwind CSS component called ReportCard for an Academic Management Information System (ACMIS).

// General Requirements:
// - A4 printable layout (210mm x 297mm)
// - Clean, professional, grayscale-friendly design
// - Use functional React components
// - Use Tailwind CSS for styling
// - Component must be modular and reusable
// - Accept two props: `data` (all report data) and `config` (toggles and system behavior)

// Layout Structure:
// 1. Header Component:
//    - Displays school name, logo placeholder, contact details
//    - Includes school motto
//    - Shows term/semester name, academic year, and term dates

// 2. StudentInfo Component:
//    - Fields: full name, admission/registration number
//    - Class/program, stream/faculty/department

// 3. AcademicTable Component:
//    - Dynamic table rendering subjects or course units
//    - Columns:
//        subject name
//        marks/score
//        grade
//        optional credit units (controlled by config.showCredits)
//        remarks
//    - Must support variable number of subjects

// 4. PerformanceSummary Component:
//    - Displays total marks or total credits
//    - Displays average score
//    - If config.useGPA is true → show GPA
//    - Else → show division/grade classification
//    - Optionally show student position if config.showRank is true

// 5. Optional Sections (render conditionally):
//    - Attendance (present, absent) → config.showAttendance
//    - Conduct/discipline → config.showConduct
//    - Co-curricular activities → config.showActivities

// 6. Comments Component:
//    - Teacher/tutor remarks
//    - Head teacher remarks

// 7. Signatures Component:
//    - Signature placeholders for class teacher and head teacher/dean
//    - Include label text under each line

// 8. Footer Component:
//    - Display grading scale legend
//    - Must support both:
//        A–F grading system
//        Division 1–4 system
//    - Render grading dynamically from data.grading array

// Styling Requirements:
// - Use Tailwind utility classes
// - Ensure proper spacing, borders, and alignment
// - Tables must be clearly visible in black-and-white printing
// - Avoid heavy colors; use light gray backgrounds where needed
// - Ensure print-friendly styles (no shadows when printing)

// System Design Considerations:
// - All sections must be separate functional components
// - Use clean props for each section
// - Ensure layout adapts for:
//      primary school (no GPA, no credits)
//      secondary school (division + optional ranking)
//      university (GPA + credit units)
// - Code should be easy to extend and maintain

// Output:
// - Return a complete working React component file
// - Include example `data` and `config` objects for testing
