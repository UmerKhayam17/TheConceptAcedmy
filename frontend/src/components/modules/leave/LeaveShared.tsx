import { useEffect, useState } from "react";
import { FileText, ImageIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { fetchLeaveAttachment, LEAVE_STATUS, type LeaveRequest, type LeaveStatus } from "@/lib/leaveApi";
import { viewPdf } from "@/lib/pdfViewer";
import { cn } from "@/lib/utils";

export function LeaveStatusPill({ status }: { status: LeaveStatus }) {
  const meta = LEAVE_STATUS[status];
  return <span className={cn("whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", meta.cls)}>{meta.label}</span>;
}

/** Opens the attached photo in a dialog, a PDF in the PDF viewer. The file is private, so it is fetched with the login. */
export function AttachmentButton({ request, className }: { request: LeaveRequest; className?: string }) {
  const { toast } = useToast();
  const [photo, setPhoto] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => () => URL.revokeObjectURL(photo), [photo]);

  if (!request.attachmentType) return null;
  const pdf = request.attachmentType === "pdf";
  const open = async () => {
    setLoading(true);
    try {
      if (pdf) await viewPdf(() => fetchLeaveAttachment(request._id), "Leave attachment.pdf");
      else setPhoto(URL.createObjectURL(await fetchLeaveAttachment(request._id)));
    } catch (err) {
      toast({ title: "Could not open the attachment", description: (err as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };
  const Icon = loading ? Loader2 : pdf ? FileText : ImageIcon;
  return (
    <>
      <Button type="button" size="sm" variant="outline" className={cn("h-8 gap-1.5", className)} disabled={loading} onClick={() => void open()}>
        <Icon className={cn("h-3.5 w-3.5", loading && "animate-spin")} /> Attachment
      </Button>
      <Dialog open={Boolean(photo)} onOpenChange={(o) => !o && setPhoto("")}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Attachment</DialogTitle>
            <DialogDescription>{request.dateLabel}</DialogDescription>
          </DialogHeader>
          {photo ? <img src={photo} alt="Leave attachment" className="max-h-[70vh] w-full rounded-lg object-contain" /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
