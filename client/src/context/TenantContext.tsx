import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { useProfile } from "@/context/ProfileContext";
import { queryClient } from "@/lib/queryClient";
import { setActingSchoolId } from "@/lib/acting-school";
import { attendanceEnabledFor, billingEnabledFor } from "@/lib/features";

interface Tenant {
  id: string;
  name: string;
  institutionType?: string;
  /** The person's role at this school: TEACHER, BURSAR or SCHOOL_ADMIN */
  role?: string;
  /** Billing (school fees) is on for this school; set by Atom support */
  billingEnabled?: boolean;
  /** The school splits classes into streams; set by the School Admin */
  usesStreams?: boolean;
  /** Staff chat ("My Chats") is on for this school; set by the School Admin */
  chatsEnabled?: boolean;
  /** Attendance (daily registers) is on for this school; set by its School Admin */
  attendanceEnabled?: boolean;
}

interface TenantContextType {
  selectedTenant: Tenant | null;
  setSelectedTenant: (tenant: Tenant | null) => void;
  tenants: Tenant[];
}

const TenantContext = createContext<TenantContextType | undefined>(undefined);

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useProfile();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);

  // Derive tenants from profile memberships, clear on logout
  useEffect(() => {
    if (profile?.memberships && profile.memberships.length > 0) {
      const derivedTenants: Tenant[] = profile.memberships.map((m) => ({
        id: m.schoolId,
        name: m.schoolName,
        institutionType: m.institutionType,
        role: m.schoolRole,
        billingEnabled: m.billingEnabled,
        usesStreams: m.usesStreams,
        chatsEnabled: m.chatsEnabled,
        attendanceEnabled: m.attendanceEnabled,
      }));
      setTenants(derivedTenants);
      if (derivedTenants.length > 0 && !selectedTenant) {
        setSelectedTenant(derivedTenants[0]);
      } else if (selectedTenant) {
        // Keep the selected school's details current when the profile reloads (e.g. support
        // switched its billing on or off)
        const fresh = derivedTenants.find((t) => t.id === selectedTenant.id);
        if (
          fresh &&
          (fresh.billingEnabled !== selectedTenant.billingEnabled ||
            fresh.usesStreams !== selectedTenant.usesStreams ||
            fresh.chatsEnabled !== selectedTenant.chatsEnabled ||
            fresh.attendanceEnabled !== selectedTenant.attendanceEnabled ||
            fresh.name !== selectedTenant.name ||
            fresh.institutionType !== selectedTenant.institutionType ||
            fresh.role !== selectedTenant.role)
        ) {
          setSelectedTenant(fresh);
        }
      }
    } else {
      // Clear tenant data on logout (when profile is null)
      setTenants([]);
      setSelectedTenant(null);
    }
  }, [profile, selectedTenant]);

  // Every API request says which school it acts in (X-School-Id), so the backend applies the
  // role the person has at *that* school. Switching schools reloads cached data.
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const id = selectedTenant?.id ?? null;
    setActingSchoolId(id);
    if (previous.current && id && previous.current !== id) queryClient.invalidateQueries();
    previous.current = id;
  }, [selectedTenant?.id]);

  return (
    <TenantContext.Provider value={{ selectedTenant, setSelectedTenant, tenants }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (context === undefined) {
    throw new Error("useTenant must be used within a TenantProvider");
  }
  return context;
}

/**
 * The signed-in person's role for the selected school. A person can have a different role at
 * each school; support (SUPER_ADMIN) and accounts without a school use their account role.
 */
export function useCurrentRole(): string | undefined {
  const { profile } = useProfile();
  const { selectedTenant } = useTenant();
  if (!profile) return undefined;
  if (profile.role === "SUPER_ADMIN") return "SUPER_ADMIN";
  return selectedTenant?.role ?? profile.role;
}

/** Whether the selected school has billing (school fees) switched on. */
export function useBillingEnabled(): boolean {
  const { selectedTenant } = useTenant();
  return billingEnabledFor(selectedTenant);
}

/** Whether the selected school has attendance (daily registers) switched on. */
export function useAttendanceEnabled(): boolean {
  const { selectedTenant } = useTenant();
  return attendanceEnabledFor(selectedTenant);
}
