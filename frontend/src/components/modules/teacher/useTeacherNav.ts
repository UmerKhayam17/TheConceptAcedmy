import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import { applyBackendModulePermissions, resolveModuleCaps } from "@/lib/permissions";
import { flattenSidebarNav, type SidebarNavItem } from "@/lib/sidebarNav";

/**
 * Teacher sidebar links the signed-in teacher may open, by sidebar id
 * (e.g. "my-classes", "attendance", "class-tests"). The phone home, menu and tab bar
 * use this so they never show a screen the teacher has no access to.
 */
export function useTeacherNav() {
  const { user } = useAuth();
  const { perms } = usePermissions();

  return useMemo(() => {
    const map = new Map<string, { label: string; href: string; item: SidebarNavItem }>();
    if (!user) return map;
    const rolePerms = applyBackendModulePermissions(
      perms[user.role],
      user.modulePermissions,
      user.role,
      user.isSystemAdmin,
    );
    for (const item of flattenSidebarNav("teacher")) {
      if (map.has(item.id)) continue;
      if (item.moduleKey !== "dashboard") {
        const caps = resolveModuleCaps(
          item.moduleKey,
          rolePerms[item.moduleKey],
          user.modulePermissions,
          user.role,
          user.isSystemAdmin,
        );
        if (!caps.canView) continue;
        if (item.requireManage && !(caps.canEdit || caps.canCreate)) continue;
      }
      map.set(item.id, { label: item.label, href: item.href("teacher"), item });
    }
    return map;
  }, [user, perms]);
}
