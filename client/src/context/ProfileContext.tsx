import React, { createContext, useContext, useEffect, useState } from "react";
import { authApi, SESSION_EXPIRED_EVENT } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

interface Profile {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  memberships?: Array<{
    schoolId: string;
    schoolName: string;
    role: string;
    schoolRole?: string;
    institutionType?: string;
    /** Billing (school fees) is on for this school; set by Atom support */
    billingEnabled?: boolean;
    /** The school splits classes into streams (S1 East, S1 West) */
    usesStreams?: boolean;
    chatsEnabled?: boolean;
    /** Attendance (daily registers) is on for this school; set by its School Admin */
    attendanceEnabled?: boolean;
  }>;
  [key: string]: any;
}

interface ProfileContextType {
  profile: Profile | null;
  setProfile: (p: Profile | null) => void;
  isAuthenticated: boolean;
  setIsAuthenticated: (val: boolean) => void;
  initialized: boolean;
  logout: () => void;
  /** Reload the profile (memberships and their school settings) from the server */
  refreshProfile: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [initialized, setInitialized] = useState(false);

  // Auto-fetch profile on mount if token exists
  useEffect(() => {
    let mounted = true;
    (async function fetchProfileIfTokenExists() {
      const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
      if (!token) {
        setIsAuthenticated(false);
        setInitialized(true);
        return;
      }

      try {
        const res = await authApi.profile();
        if (!res.ok) {
          if (res.status === 401) localStorage.removeItem("access_token");
          setIsAuthenticated(false);
          setInitialized(true);
          return;
        }
        const data = await res.json();
        if (mounted) {
          setProfile(data);
          setIsAuthenticated(true);
          setInitialized(true);
        }
      } catch {
        setIsAuthenticated(false);
        setInitialized(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const refreshProfile = async () => {
    try {
      const res = await authApi.profile();
      if (res.ok) setProfile(await res.json());
    } catch {}
  };

  // Signs out entirely: token, cached data and remembered page choices go.
  const logout = () => {
    setProfile(null);
    setIsAuthenticated(false);
    queryClient.clear();
    try {
      localStorage.removeItem("access_token");
      sessionStorage.clear();
    } catch {}
  };

  // The server no longer accepts the session (expired, signed out elsewhere, account disabled
  // or unverified): sign out and go to the login page, which says why.
  useEffect(() => {
    const onExpired = () => {
      if (!localStorage.getItem("access_token")) return; // already signed out
      logout();
      const back = window.location.pathname + window.location.search;
      window.location.replace(`/login?expired=1${back.startsWith("/login") ? "" : `&next=${encodeURIComponent(back)}`}`);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, []);

  return (
    <ProfileContext.Provider value={{ profile, setProfile, isAuthenticated, setIsAuthenticated, initialized, logout, refreshProfile }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used within ProfileProvider");
  return ctx;
}
