import type { Role } from "@/lib/auth";
import type { ModuleActionCaps } from "@/lib/permissions";
import LeaveAdmin from "./LeaveAdmin";
import LeaveApply from "./LeaveApply";
import LeaveDetail from "./LeaveDetail";

/** Leave requests (panel slug `leave`): admins answer them, everyone else applies. */
export default function LeaveModule({ role, caps, section }: { role: Role; caps: ModuleActionCaps; section?: string }) {
  if (role === "admin") {
    return section ? <LeaveDetail key={section} id={section} canDecide={caps.canCreate} /> : <LeaveAdmin canDecide={caps.canCreate} />;
  }
  return <LeaveApply role={role} creating={section === "new"} />;
}
