import { useQuery } from "@tanstack/react-query";
import { useTenant } from "@/context/TenantContext";
import { LIST_POLL_MS, staffChatApi } from "@/lib/staff-chat-api";

/** Unread staff chat messages in the selected school, checked every 30 s while the tab is visible */
export function useStaffChatUnread(enabled: boolean): number {
  const { selectedTenant } = useTenant();
  const q = useQuery({
    queryKey: ["staff-chat", "unread", selectedTenant?.id],
    queryFn: staffChatApi.unread,
    enabled,
    refetchInterval: LIST_POLL_MS,
    retry: false,
  });
  return q.data?.total ?? 0;
}
