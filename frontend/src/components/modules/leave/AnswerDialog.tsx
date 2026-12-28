import { useState } from "react";
import { Ban, Check, X } from "lucide-react";
import {
  cancelBtnClass,
  dialogShellClass,
  FormField,
  ModalFooter,
  ModalHeader,
} from "@/components/modules/student-management/staffAdvanceShared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export type Action = "approve" | "reject" | "cancel";

const ICONS = { approve: Check, reject: X, cancel: Ban };

type Props = {
  open: boolean;
  action: Action;
  title: string;
  /** Who and when. */
  description: string;
  /** What happens after confirming. */
  message: string;
  placeholder: string;
  confirmLabel: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
};

/** Confirm an answer to leave requests, with an optional note. Same design as the Advances & Loans modals. */
export default function AnswerDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={(o) => !o && !props.busy && props.onClose()}>
      <DialogContent className={dialogShellClass("sm:max-w-[28rem]")}>
        <AnswerForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so the note starts empty every time. */
function AnswerForm({ action, title, description, message, placeholder, confirmLabel, busy, onClose, onConfirm }: Props) {
  const [note, setNote] = useState("");
  const Icon = ICONS[action];
  return (
    <>
      <ModalHeader icon={Icon} title={title} description={description} />
      <div className="space-y-4 overflow-y-auto bg-muted/30 px-5 py-4">
        <p className="text-sm text-muted-foreground">{message}</p>
        <FormField label={action === "approve" ? "Note (optional)" : "Reason (optional)"}>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={placeholder}
            maxLength={500}
            rows={3}
            className="bg-background"
          />
        </FormField>
      </div>
      <ModalFooter>
        <Button type="button" variant="outline" className={cancelBtnClass} disabled={busy} onClick={onClose}>
          {action === "cancel" ? "Keep it" : "Cancel"}
        </Button>
        <Button
          type="button"
          variant={action === "approve" ? "default" : "destructive"}
          className="h-10 w-full gap-2 sm:w-auto"
          disabled={busy}
          onClick={() => onConfirm(note.trim())}
        >
          <Icon className="h-4 w-4" /> {busy ? "Please wait…" : confirmLabel}
        </Button>
      </ModalFooter>
    </>
  );
}
