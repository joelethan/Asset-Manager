import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useProfile } from "@/context/ProfileContext";
import { useToast } from "@/hooks/use-toast";
import { authApi } from "@/lib/api";
import { getPostAuthRedirect } from "@/lib/auth-flow";
import { loginUserSchema, type LoginUserRequest } from "@/lib/schemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Eye, EyeOff, MailCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useSearch } from "wouter";

export default function Login() {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const search = new URLSearchParams(useSearch());
  const resetSuccess = search.get("reset") === "success";
  // Set by Register: the account exists but must be verified before signing in.
  const justRegistered = search.get("registered") === "1";
  // Set when the session ended while the app was open.
  const sessionExpired = search.get("expired") === "1";
  // The address that was refused for not being verified, so a new link can be sent to it.
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const { setProfile, setIsAuthenticated, logout } = useProfile();
  const form = useForm<LoginUserRequest>({
    resolver: zodResolver(loginUserSchema),
    defaultValues: {
      email: search.get("email") ?? "",
      password: "",
    },
  });
  // Carried to Forgot password so the user doesn't retype it.
  const loginEmail = form.watch("email")?.trim();

  async function onSubmit(values: LoginUserRequest) {
    setIsLoading(true);
    setServerError(null);
    setUnverifiedEmail(null);
    setResendState("idle");
    try {
      const res = await authApi.login(values.email, values.password);
      const data = await res.json();

      if (!res.ok) {
        // Handle authentication errors with proper UI display
        const errorMessage = data.error?.message || data.message || "Invalid email or password.";
        setServerError(errorMessage);
        if (data.error?.reason === "EMAIL_NOT_VERIFIED") {
          // Not a wrong password: offer a new link instead of the failure toast.
          setUnverifiedEmail(values.email.trim());
          return;
        }

        // Also show toast for additional feedback
        toast({
          title: "Login failed",
          description: errorMessage,
          variant: "destructive",
        });
        return;
      }

      // Save access token
      if (data.access_token) {
        try {
          localStorage.setItem("access_token", data.access_token);
        } catch { }
      }

      // Fetch profile and store in context before redirecting to the protected app.
      let profile = null;
      try {
        const profileRes = await authApi.profile();
        if (!profileRes.ok) {
          throw new Error("Profile fetch failed");
        }
        profile = await profileRes.json();
        setProfile(profile);
        setIsAuthenticated(true);
      } catch {
        logout();
        setServerError("Login succeeded, but your account data could not be loaded. Please try again.");
        toast({
          title: "Sign-in incomplete",
          description: "We could not load your account. Please try signing in again.",
          variant: "destructive",
        });
        return;
      }

      // Back to the page the user was on when their session ended (same-site paths only)
      const next = search.get("next");
      const target = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : getPostAuthRedirect(profile);
      toast({ title: "Success", description: "You have been logged in successfully." });
      navigate(target, { replace: true });
    } catch (error) {
      const errorMsg = "An unexpected error occurred. Please try again later." + (error instanceof Error ? ` (${error.message})` : "");
      setServerError(errorMsg);
      toast({
        title: "Error",
        description: errorMsg,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function resendVerification() {
    if (!unverifiedEmail) return;
    setResendState("sending");
    try {
      const res = await authApi.resendVerificationByEmail(unverifiedEmail);
      setResendState(res.ok ? "sent" : "failed");
    } catch {
      setResendState("failed");
    }
  }

  return (
    <AppLayout
      title=""
      description="Sign In to your account."
      breadcrumbs={[{ label: "Login" }]}
      centered
      logo
    >
      <div className="max-w-md mx-auto">
        <Card className="shadow-sm border-slate-200">
          <CardHeader>
            <CardTitle>Sign In</CardTitle>
            <CardDescription>Enter your credentials to access your account.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                {resetSuccess && !serverError && (
                  <Alert className="border-green-200 bg-green-50 text-green-800">
                    <CheckCircle2 className="h-4 w-4 !text-green-600" />
                    <AlertDescription>
                      Password has been reset successfully. Sign in with your new password.
                    </AlertDescription>
                  </Alert>
                )}

                {sessionExpired && !serverError && (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>Your session has ended. Please sign in again.</AlertDescription>
                  </Alert>
                )}
                {justRegistered && !serverError && (
                  <Alert className="border-green-200 bg-green-50 text-green-800">
                    <MailCheck className="h-4 w-4 !text-green-600" />
                    <AlertDescription>
                      Account created. We've emailed you a link to verify your address. Verify it, then sign in.
                    </AlertDescription>
                  </Alert>
                )}

                {serverError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      {serverError}
                      {unverifiedEmail && (
                        <span className="mt-2 block">
                          {resendState === "sent" ? (
                            <>A new verification link has been sent to {unverifiedEmail}.</>
                          ) : (
                            <Button type="button" variant="outline" size="sm" className="mt-1"
                              disabled={resendState === "sending"} onClick={resendVerification}>
                              {resendState === "sending" ? "Sending..." : "Resend verification email"}
                            </Button>
                          )}
                          {resendState === "failed" && (
                            <span className="mt-1 block">We couldn't send it right now. Please try again in a few minutes.</span>
                          )}
                        </span>
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Address</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="your.email@example.com" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem className="relative">
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input
                            type={showPassword ? "text" : "password"}
                            placeholder="********"
                            {...field}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </FormControl>
                      {/* Placed after the input so Tab goes email → password → this link;
                          positioned to still sit beside the "Password" label. */}
                      <Link
                        href={`/forgot-password${loginEmail ? `?email=${encodeURIComponent(loginEmail)}` : ""}`}
                        className="absolute right-0 top-0 !mt-0 text-sm font-medium text-primary hover:underline"
                      >
                        Forgot password?
                      </Link>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => {
                    form.reset();
                    setServerError(null);
                  }} disabled={isLoading} className="flex-1">
                    Clear
                  </Button>
                  <Button type="submit" disabled={isLoading} className="flex-1">
                    {isLoading ? "Signing in..." : "Sign In"}
                  </Button>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
