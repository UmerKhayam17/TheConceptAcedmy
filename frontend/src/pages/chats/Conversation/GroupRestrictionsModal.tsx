/**
 * Group restrictions (inside one group): block many members at once from sending in THIS group,
 * picked by role (parents / teachers / staff) or by name. They can still read the group and
 * message people directly. Group admins can't be restricted.
 */
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Check, Loader2, Search, Trash2, UserPlus, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import api, { updateConversationMeta, userIdStr } from "@/services/socket/chat.api";
import UserAvatar from "../Shared/UserAvatar";
import { isRestrictedNow } from "../Shared/sendRestriction";

type RoleKey = "all" | "parent" | "teacher" | "staff";

type Member = {
  id: string;
  name: string;
  role: Exclude<RoleKey, "all">;
  roleText: string;
  avatar?: string;
  restricted: boolean;
  reason: string;
  until: string | null;
};

const shellClass = cn(
  "flex w-[calc(100vw-1.5rem)] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:w-full sm:p-0 max-h-[94dvh] sm:max-w-[38rem]",
  "[&>button]:right-5 [&>button]:top-5 [&>button]:text-primary-foreground [&>button]:opacity-100 [&>button]:hover:text-primary-foreground",
);

type ChatUser = {
  _id?: string;
  name?: string;
  designation?: string;
  role?: { name?: string } | string;
  profile_image?: string;
  profileImage?: string;
};
type Participant = {
  role?: string;
  userId?: ChatUser | string;
  canSend?: boolean;
  sendBlockedReason?: string;
  sendBlockedUntil?: string | null;
};


export default function GroupRestrictionsModal({
  open,
  onClose,
  conv,
  myId,
}: {
  open: boolean;
  onClose: () => void;
  conv: { _id: string; title?: string; participants?: Participant[] };
  myId: string;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<"list" | "add">("list");
  const [roleFilter, setRoleFilter] = useState<RoleKey>("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  // Group members who can be restricted: not group admins, not me.
  const members: Member[] = useMemo(
    () =>
      (conv?.participants || [])
        .filter((p) => p.role !== "admin" && userIdStr(p.userId) !== userIdStr(myId))
        .map((p) => {
          const u: ChatUser = p.userId && typeof p.userId === "object" ? p.userId : {};
          const rn = String((typeof u.role === "object" && u.role?.name) || "").toLowerCase();
          const role: Member["role"] = rn === "parent" ? "parent" : rn === "teacher" ? "teacher" : "staff";
          return {
            id: String(u._id || (typeof p.userId === "string" ? p.userId : "")),
            name: u.name || "Unknown",
            role,
            roleText: u.designation || (rn ? rn.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()) : "Member"),
            avatar: u.profile_image || u.profileImage,
            restricted: isRestrictedNow(p),
            reason: p.sendBlockedReason || "",
            until: p.sendBlockedUntil || null,
          };
        })
        .sort((a: Member, b: Member) => a.name.localeCompare(b.name)),
    [conv?.participants, myId],
  );
  const restricted = members.filter((m) => m.restricted);
  const counts = {
    all: members.length,
    parent: members.filter((m) => m.role === "parent").length,
    teacher: members.filter((m) => m.role === "teacher").length,
    staff: members.filter((m) => m.role === "staff").length,
  };
  const visible = members.filter(
    (m) =>
      (roleFilter === "all" || m.role === roleFilter) &&
      (!q.trim() || m.name.toLowerCase().includes(q.trim().toLowerCase())),
  );
  const pickable = visible.filter((m) => !m.restricted);
  const allOn = pickable.length > 0 && pickable.every((m) => selected.includes(m.id));

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleAll = () =>
    setSelected((prev) =>
      allOn ? prev.filter((id) => !pickable.some((m) => m.id === id)) : [...new Set([...prev, ...pickable.map((m) => m.id)])],
    );

  const reset = () => {
    setSelected([]);
    setReason("");
    setQ("");
    setRoleFilter("all");
  };
  const close = () => {
    reset();
    setTab("list");
    onClose();
  };

  const save = async (userIds: string[], canSend: boolean) => {
    setBusy(true);
    try {
      const res = await api.setMembersSendingBulk(conv._id, {
        userIds,
        canSend,
        reason: canSend ? undefined : reason.trim() || undefined,
        until: null, // restrictions are permanent until an admin removes them
      });
      if (res?.participants) updateConversationMeta(qc, conv._id, { participants: res.participants });
      toast({
        title: canSend
          ? "Restriction removed"
          : `${res.changed} ${res.changed === 1 ? "member" : "members"} restricted in this group`,
        description: canSend ? "They can send in this group again." : "They can still read this group and message people directly.",
      });
      if (!canSend) {
        reset();
        setTab("list");
      }
    } catch (e) {
      toast({ title: "Could not save", description: e instanceof Error ? e.message : "Try again", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const ROLE_CHIPS: [RoleKey, string][] = [
    ["all", "All"],
    ["parent", "Parents"],
    ["teacher", "Teachers"],
    ["staff", "Staff"],
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className={shellClass}>
        <DialogHeader className="shrink-0 space-y-1 bg-primary px-6 py-4 pr-12 text-left text-primary-foreground">
          <DialogTitle className="flex items-center gap-3 text-xl font-semibold text-primary-foreground">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary-foreground/15">
              <Ban className="h-5 w-5" />
            </span>
            Group restrictions
          </DialogTitle>
          <DialogDescription className="pl-12 text-primary-foreground/80">
            {conv?.title ? `${conv.title} · ` : ""}people listed here can read this group and message people directly, but
            can't send in this group.
          </DialogDescription>
        </DialogHeader>

        <div className="flex shrink-0 gap-1 border-b bg-background px-5 pt-3" role="tablist">
          {(
            [
              ["list", `Restricted (${restricted.length})`],
              ["add", "Add people"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                "-mb-px border-b-2 px-3 pb-2.5 text-sm font-semibold transition-colors",
                tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/30 px-5 py-4">
          {tab === "list" ? (
            <section className="rounded-md border bg-background">
              {restricted.length === 0 ? (
                <div className="px-6 py-10 text-center">
                  <p className="font-semibold text-[#1a2b4b]">No one is restricted in this group</p>
                  <p className="mt-1 text-sm text-muted-foreground">Use “Add people” to block members from sending here.</p>
                </div>
              ) : (
                <ul className="divide-y" aria-label="Restricted members">
                  {restricted.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                      <UserAvatar name={m.name} avatarUrl={m.avatar} size={38} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {m.name}
                          <span className="ml-2 text-xs font-medium text-muted-foreground">{m.roleText}</span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.reason ? m.reason : "Blocked from sending in this group"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 shrink-0 gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                        disabled={busy}
                        onClick={() => void save([m.id], true)}
                        aria-label={`Remove restriction for ${m.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <div className="space-y-4">
              <section className="rounded-md border bg-background">
                <div className="flex flex-wrap gap-2 border-b p-3" role="group" aria-label="Role">
                  {ROLE_CHIPS.filter(([k]) => k === "all" || counts[k] > 0).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setRoleFilter(k)}
                      aria-pressed={roleFilter === k}
                      className={cn(
                        "h-8 rounded-full border px-3 text-xs font-semibold transition-colors",
                        roleFilter === k ? "border-primary bg-primary text-primary-foreground" : "border-input hover:bg-muted/50",
                      )}
                    >
                      {label} ({counts[k]})
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 border-b p-3">
                  <div className="flex h-10 flex-1 items-center gap-2 rounded-md border border-input px-3">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <input
                      aria-label="Search members"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="Search members by name…"
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                    />
                  </div>
                  <Button type="button" variant="outline" className="h-10 shrink-0" disabled={pickable.length === 0} onClick={toggleAll}>
                    {allOn ? "Unselect all" : `Select all (${pickable.length})`}
                  </Button>
                </div>
                <ul className="max-h-[36dvh] overflow-y-auto">
                  {visible.length === 0 ? (
                    <li className="p-6 text-center text-sm text-muted-foreground">No members here.</li>
                  ) : (
                    visible.map((m) => {
                      const on = selected.includes(m.id);
                      return (
                        <li key={m.id}>
                          <button
                            type="button"
                            disabled={m.restricted}
                            onClick={() => toggle(m.id)}
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/40 disabled:cursor-default disabled:opacity-60"
                          >
                            <UserAvatar name={m.name} avatarUrl={m.avatar} size={36} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{m.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {m.restricted ? "Already restricted" : m.roleText}
                              </span>
                            </span>
                            <span
                              className={cn(
                                "grid h-5 w-5 shrink-0 place-items-center rounded-full border-2",
                                on || m.restricted ? "border-primary bg-primary text-primary-foreground" : "border-slate-300",
                              )}
                            >
                              {on || m.restricted ? <Check className="h-3 w-3" /> : null}
                            </span>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </section>

              <section className="space-y-3 rounded-md border bg-background p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-primary">Selected: {selected.length}</span>
                  {selected.slice(0, 6).map((id) => {
                    const m = members.find((x) => x.id === id);
                    return m ? (
                      <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {m.name}
                        <button type="button" aria-label={`Unselect ${m.name}`} onClick={() => toggle(id)}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ) : null;
                  })}
                  {selected.length > 6 ? <span className="text-xs text-muted-foreground">+{selected.length - 6} more</span> : null}
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="grp-restrict-reason" className="text-sm font-medium text-muted-foreground">
                      Reason (optional)
                    </Label>
                    <Input
                      id="grp-restrict-reason"
                      value={reason}
                      maxLength={300}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Please use direct messages"
                    />
                </div>
              </section>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full gap-2 border-primary text-primary hover:bg-primary/5 hover:text-primary sm:w-auto"
            onClick={close}
          >
            Close
          </Button>
          {tab === "add" ? (
            <Button
              type="button"
              className="h-10 w-full gap-2 sm:w-auto"
              disabled={selected.length === 0 || busy}
              onClick={() => void save(selected, false)}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Ban className="h-4 w-4" />}
              Restrict {selected.length || ""} {selected.length === 1 ? "person" : "people"}
            </Button>
          ) : (
            <Button type="button" className="h-10 w-full gap-2 sm:w-auto" onClick={() => setTab("add")}>
              <UserPlus className="h-4 w-4" /> Add people
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
