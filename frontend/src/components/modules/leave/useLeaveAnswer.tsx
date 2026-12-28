import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NoteDialog } from "@/components/modules/appointments/AppointmentShared";
import { useToast } from "@/hooks/use-toast";
import { answerLeave, daysText, LEAVE_KEY, leavePerson, type LeaveRequest } from "@/lib/leaveApi";

type Action = "approve" | "reject" | "cancel";

const DIALOG: Record<Action, { title: string; confirm: string; placeholder: string }> = {
  approve: { title: "Approve this leave?", confirm: "Approve", placeholder: "Note for the applicant (optional)" },
  reject: { title: "Decline this request?", confirm: "Decline", placeholder: "Reason (optional), the applicant will see it" },
  cancel: { title: "Cancel this approved leave?", confirm: "Cancel leave", placeholder: "Reason (optional), the applicant will see it" },
};

function describe(action: Action, r: LeaveRequest) {
  const who = `${leavePerson(r)}, ${r.dateLabel}.`;
  if (action === "reject") return `${who} The applicant will be notified.`;
  if (action === "cancel") return `${who} Leave marks from today on are removed from attendance; past days become absent.`;
  return `${who} School days will be marked as Leave in attendance.${
    r.kind === "staff" ? " Leave days are deducted from salary, the same as when you mark leave by hand." : ""
  }`;
}

/** Approve / decline / cancel one request: `ask` opens the confirmation, `answerDialog` must be rendered on the page. */
export function useLeaveAnswer() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<{ action: Action; request: LeaveRequest } | null>(null);

  const answer = useMutation({
    mutationFn: ({ action, id, note }: { action: Action; id: string; note: string }) => answerLeave(id, action, note),
    onSuccess: (r, { action }) => {
      toast({
        title: { approve: "Leave approved", reject: "Request declined", cancel: "Leave cancelled" }[action],
        description:
          action === "approve"
            ? `${daysText(r.markedDays.length)} marked as Leave in attendance.${
                r.markedDays.length < r.schoolDays ? " Days already attended or off were left as they are." : ""
              }`
            : "The applicant has been notified.",
      });
      setDialog(null);
    },
    onError: (err: Error) => {
      toast({ title: "Could not save", description: err.message, variant: "destructive" });
      setDialog(null);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: LEAVE_KEY }),
  });

  return {
    ask: (action: Action, request: LeaveRequest) => setDialog({ action, request }),
    answerDialog: (
      <NoteDialog
        open={Boolean(dialog)}
        title={dialog ? DIALOG[dialog.action].title : ""}
        description={dialog ? describe(dialog.action, dialog.request) : undefined}
        placeholder={dialog ? DIALOG[dialog.action].placeholder : undefined}
        confirmLabel={dialog ? DIALOG[dialog.action].confirm : ""}
        destructive={dialog?.action !== "approve"}
        busy={answer.isPending}
        onClose={() => setDialog(null)}
        onConfirm={(note) => dialog && answer.mutate({ action: dialog.action, id: dialog.request._id, note })}
      />
    ),
  };
}
