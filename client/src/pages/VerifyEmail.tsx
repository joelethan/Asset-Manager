import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useProfile } from "@/context/ProfileContext";
import { CircleCheck, CircleX } from "lucide-react";
import { Link, useSearch } from "wouter";

/** Where the backend's /auth/verify-email link lands: ?status=success | already_verified | invalid */
export default function VerifyEmail() {
  const status = new URLSearchParams(useSearch()).get("status");
  const { isAuthenticated } = useProfile();
  const ok = status === "success" || status === "already_verified";

  const title = status === "success" ? "Email verified" : status === "already_verified" ? "Email already verified" : "This link doesn't work";
  const text = ok
    ? isAuthenticated
      ? "Your email address is verified. You can carry on setting up your school."
      : "Your email address is verified. Log in to carry on."
    : "This verification link is invalid or has already been used. If you still see “Email not verified” after logging in, use “Resend verification” to get a new link.";

  return (
    <AppLayout title="Verify email" centered>
      <div className="max-w-md mx-auto">
        <Card className="shadow-sm border-slate-200">
          <CardHeader className="items-center text-center">
            {ok ? <CircleCheck className="h-10 w-10 text-emerald-600" /> : <CircleX className="h-10 w-10 text-red-600" />}
            <CardTitle>{title}</CardTitle>
            <CardDescription>{text}</CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild>
              {/* "/" sends a logged-in user on to Create School or the dashboard */}
              <Link href={isAuthenticated ? "/" : "/login"}>{isAuthenticated ? "Continue" : "Log in"}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
