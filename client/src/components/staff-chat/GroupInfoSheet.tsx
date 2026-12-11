import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Crown, Globe, Loader2, Lock, LogOut, UserMinus, UserPlus } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/context/ProfileContext";
import { useToast } from "@/hooks/use-toast";
import { initials, staffChatApi, type ChatDetail } from "@/lib/staff-chat-api";
import { PeoplePicker, usePeople } from "./StartChatDialogs";

/** Group info: name, description, private/public, members; add, remove, leave. */
export function GroupInfoSheet({ open, onOpenChange, detail, onLeft }: { open: boolean; onOpenChange: (o: boolean) => void; detail: ChatDetail; onLeft: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { profile } = useProfile();
  const myId = (profile as { id?: string } | null)?.id;
  const [name, setName] = useState(detail.name ?? "");
  const [description, setDescription] = useState(detail.description ?? "");
  const [adding, setAdding] = useState<string[] | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const people = usePeople(open && adding !== null);

  useEffect(() => {
    if (open) {
      setName(detail.name ?? "");
      setDescription(detail.description ?? "");
      setAdding(null);
    }
  }, [open, detail.name, detail.description]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["staff-chat", "detail", detail.id] });
    qc.invalidateQueries({ queryKey: ["staff-chat", "list"] });
  };
  const fail = (title: string) => (e: Error) => toast({ title, description: e.message, variant: "destructive" });

  const save = useMutation({
    mutationFn: (input: { name?: string; description?: string; isPublic?: boolean }) => staffChatApi.updateGroup(detail.id, input),
    onSuccess: () => {
      refresh();
      toast({ title: "Group saved" });
    },
    onError: fail("Couldn't save the group"),
  });
  const add = useMutation({
    mutationFn: (ids: string[]) => staffChatApi.addMembers(detail.id, ids),
    onSuccess: ({ added }) => {
      setAdding(null);
      refresh();
      toast({ title: added === 1 ? "1 person added" : `${added} people added` });
    },
    onError: fail("Couldn't add people"),
  });
  const remove = useMutation({
    mutationFn: (userId: string) => staffChatApi.removeMember(detail.id, userId),
    onSuccess: refresh,
    onError: fail("Couldn't remove them"),
  });
  const leave = useMutation({
    mutationFn: () => staffChatApi.leave(detail.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["staff-chat"] });
      onOpenChange(false);
      onLeft();
    },
    onError: fail("Couldn't leave the group"),
  });

  const changed = name.trim() !== (detail.name ?? "") || description.trim() !== (detail.description ?? "");
  const isPublic = detail.kind === "PUBLIC_GROUP";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Group info</SheetTitle>
          <SheetDescription>{isPublic ? "Public: any staff member at the school can join." : "Private: only people who are added can see it."}</SheetDescription>
        </SheetHeader>

        {detail.canRename ? (
          <form
            className="mt-6 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate({ name: name.trim(), description: description.trim() });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="info-name">Group name</Label>
              <Input id="info-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="info-description">Description</Label>
              <Textarea id="info-description" value={description} maxLength={300} rows={2} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="flex items-center justify-between rounded-md border border-slate-200 p-3">
              <span className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                {isPublic ? <Globe className="h-4 w-4" /> : <Lock className="h-4 w-4" />} Public group
              </span>
              <Switch checked={isPublic} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ isPublic: v })} aria-label="Public group" />
            </div>
            {changed && (
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={save.isPending || name.trim().length < 2}>
                  {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Save
                </Button>
              </div>
            )}
          </form>
        ) : (
          <div className="mt-6">
            <p className="font-semibold text-slate-900">{detail.name}</p>
            {detail.description && <p className="mt-1 text-sm text-slate-600">{detail.description}</p>}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            {detail.members.length} {detail.members.length === 1 ? "member" : "members"}
          </h3>
          {detail.canAdd && adding === null && (
            <Button size="sm" variant="outline" onClick={() => setAdding([])}>
              <UserPlus className="mr-1.5 h-4 w-4" /> Add people
            </Button>
          )}
        </div>

        {adding !== null && (
          <div className="mt-3 space-y-2 rounded-md border border-slate-200 p-3">
            <PeoplePicker
              people={people.data}
              loading={people.isLoading}
              selected={adding}
              multi
              exclude={detail.members.map((m) => m.id)}
              onToggle={(id) => setAdding((s) => (s ?? []).includes(id) ? (s ?? []).filter((x) => x !== id) : [...(s ?? []), id])}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setAdding(null)}>
                Cancel
              </Button>
              <Button size="sm" disabled={!adding.length || add.isPending} onClick={() => add.mutate(adding)}>
                {add.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Add {adding.length || ""}
              </Button>
            </div>
          </div>
        )}

        <ul className="mt-3 divide-y divide-slate-100">
          {detail.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{initials(m.name)}</span>
              <span className="flex-1 text-sm text-slate-900">
                {m.name}
                {m.id === myId && <span className="text-slate-500"> (you)</span>}
              </span>
              {m.role === "OWNER" && (
                <span className="flex items-center gap-1 text-xs text-amber-700">
                  <Crown className="h-3.5 w-3.5" /> Owner
                </span>
              )}
              {detail.canRemove && m.id !== myId && (
                <Button size="icon" variant="ghost" className="h-8 w-8 text-slate-500 hover:text-red-600" disabled={remove.isPending} onClick={() => remove.mutate(m.id)} aria-label={`Remove ${m.name}`}>
                  <UserMinus className="h-4 w-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>

        {detail.canLeave && (
          <Button variant="outline" className="mt-6 text-red-600 hover:text-red-700" onClick={() => setConfirmLeave(true)}>
            <LogOut className="mr-2 h-4 w-4" /> Leave group
          </Button>
        )}

        <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Leave {detail.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                You'll stop getting its messages.{" "}
                {isPublic ? "You can join again any time." : "To come back, someone in the group will need to add you."}
                {detail.myRole === "OWNER" && " If you're the only owner, the longest-standing member becomes owner."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Stay</AlertDialogCancel>
              <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => leave.mutate()}>
                Leave group
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
