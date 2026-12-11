import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Loader2, Lock, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { roleLabel } from "@/lib/roles";
import { initials, staffChatApi, type ChatPerson } from "@/lib/staff-chat-api";

/** Staff of the school, searchable; pick one (DM) or several (group) */
export function PeoplePicker({
  people,
  loading,
  selected,
  onToggle,
  multi,
  exclude = [],
}: {
  people: ChatPerson[] | undefined;
  loading: boolean;
  selected: string[];
  onToggle: (id: string) => void;
  multi: boolean;
  exclude?: string[];
}) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (people ?? []).filter((p) => !exclude.includes(p.id) && (!s || p.name.toLowerCase().includes(s)));
  }, [people, q, exclude]);
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search staff by name" className="pl-8" autoFocus={!multi} />
      </div>
      <div className="max-h-64 overflow-y-auto rounded-md border border-slate-200">
        {loading ? (
          <p className="p-4 text-center text-sm text-slate-500">Loading staff…</p>
        ) : !shown.length ? (
          <p className="p-4 text-center text-sm text-slate-500">{q ? "Nobody matches that name." : "No other staff at this school yet."}</p>
        ) : (
          shown.map((p) => {
            const on = selected.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onToggle(p.id)}
                className={`flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left last:border-0 ${on ? "bg-primary/5" : "hover:bg-slate-50"}`}
              >
                {multi && <Checkbox checked={on} tabIndex={-1} aria-hidden />}
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{initials(p.name)}</span>
                <span className="flex-1 text-sm font-medium text-slate-900">{p.name}</span>
                <span className="text-xs text-slate-500">{roleLabel(p.role)}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function usePeople(enabled: boolean) {
  return useQuery({ queryKey: ["staff-chat", "people"], queryFn: staffChatApi.people, enabled, staleTime: 60_000 });
}

/** New message: pick a person, open (or reuse) your DM with them */
export function NewMessageDialog({ open, onOpenChange, onOpened }: { open: boolean; onOpenChange: (o: boolean) => void; onOpened: (chatId: string) => void }) {
  const people = usePeople(open);
  const { toast } = useToast();
  const qc = useQueryClient();
  const openDm = useMutation({
    mutationFn: staffChatApi.openDm,
    onSuccess: ({ id }) => {
      qc.invalidateQueries({ queryKey: ["staff-chat", "list"] });
      onOpenChange(false);
      onOpened(id);
    },
    onError: (e: Error) => toast({ title: "Couldn't open the chat", description: e.message, variant: "destructive" }),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>Choose who to message. Only staff at this school are listed.</DialogDescription>
        </DialogHeader>
        <PeoplePicker people={people.data} loading={people.isLoading} selected={[]} multi={false} onToggle={(id) => !openDm.isPending && openDm.mutate(id)} />
        {openDm.isPending && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Opening…
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** New group: name, optional description, private or public, and who to add */
export function NewGroupDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (chatId: string) => void }) {
  const people = usePeople(open);
  const { toast } = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const nameProblem = name.trim().length < 2 ? "Give the group a name (at least 2 characters)." : null;

  const reset = () => {
    setName("");
    setDescription("");
    setIsPublic(false);
    setMemberIds([]);
    setTried(false);
  };
  const create = useMutation({
    mutationFn: staffChatApi.createGroup,
    onSuccess: ({ id }) => {
      qc.invalidateQueries({ queryKey: ["staff-chat", "list"] });
      onOpenChange(false);
      reset();
      onCreated(id);
    },
    onError: (e: Error) => toast({ title: "Couldn't create the group", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New group</DialogTitle>
          <DialogDescription>You'll be the group's owner: you can rename it and add or remove people.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (nameProblem) return;
            create.mutate({ name: name.trim(), description: description.trim() || undefined, isPublic, memberIds });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="group-name">Group name</Label>
            <Input id="group-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. P.5 teachers" autoFocus />
            {tried && nameProblem && <p className="text-xs text-red-600">{nameProblem}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="group-description">Description (optional)</Label>
            <Textarea id="group-description" value={description} maxLength={300} rows={2} onChange={(e) => setDescription(e.target.value)} placeholder="What's this group for?" />
          </div>
          <div className="flex items-start justify-between gap-4 rounded-md border border-slate-200 p-3">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                {isPublic ? <Globe className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {isPublic ? "Public group" : "Private group"}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {isPublic ? "Any staff member at the school can find and join it." : "Only people who are added can see it."}
              </p>
            </div>
            <Switch checked={isPublic} onCheckedChange={setIsPublic} aria-label="Public group" />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Users className="h-4 w-4" /> Add people {memberIds.length > 0 && <span className="text-slate-500">({memberIds.length} chosen)</span>}
            </Label>
            <PeoplePicker
              people={people.data}
              loading={people.isLoading}
              selected={memberIds}
              multi
              onToggle={(id) => setMemberIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create group
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Public groups you haven't joined yet */
export function BrowseGroupsDialog({ open, onOpenChange, onJoined }: { open: boolean; onOpenChange: (o: boolean) => void; onJoined: (chatId: string) => void }) {
  const groups = useQuery({ queryKey: ["staff-chat", "public-groups"], queryFn: staffChatApi.publicGroups, enabled: open });
  const { toast } = useToast();
  const qc = useQueryClient();
  const join = useMutation({
    mutationFn: staffChatApi.join,
    onSuccess: ({ id }) => {
      qc.invalidateQueries({ queryKey: ["staff-chat"] });
      onOpenChange(false);
      onJoined(id);
    },
    onError: (e: Error) => toast({ title: "Couldn't join", description: e.message, variant: "destructive" }),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Public groups</DialogTitle>
          <DialogDescription>Groups any staff member at this school can join.</DialogDescription>
        </DialogHeader>
        <div className="max-h-80 overflow-y-auto">
          {groups.isLoading ? (
            <p className="p-4 text-center text-sm text-slate-500">Loading groups…</p>
          ) : groups.error ? (
            <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{(groups.error as Error).message}</p>
          ) : !groups.data?.length ? (
            <p className="p-6 text-center text-sm text-slate-500">No public groups to join. You're in all of them, or none have been made yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {groups.data.map((g) => (
                <li key={g.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{g.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {g.memberCount} {g.memberCount === 1 ? "member" : "members"}
                      {g.description ? ` · ${g.description}` : ""}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" disabled={join.isPending} onClick={() => join.mutate(g.id)}>
                    Join
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
