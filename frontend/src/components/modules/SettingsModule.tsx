import { Card } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { Role } from "@/lib/auth";
import { UserAvatarBadge } from "@/components/PanelUserMenu";
import ParentMobileProfile from "@/components/modules/parent/ParentMobileProfile";
import TeacherMobileProfile from "@/components/modules/teacher/TeacherMobileProfile";
import { cn } from "@/lib/utils";

const SettingsModule = () => {
  const { user } = useAuth();
  const role = (user?.role ?? "admin") as Role;
  const isParent = role === "parent";
  const isTeacher = role === "teacher";

  // Permission panels temporarily hidden.
  // const { perms } = usePermissions();
  // const rolePerms = applyBackendModulePermissions(
  //   perms[role],
  //   user?.modulePermissions,
  //   role,
  //   user?.isSystemAdmin,
  // );
  // const catalogCaps = resolveModuleCaps(
  //   "permission-catalog" as ModuleKey,
  //   rolePerms["permission-catalog"],
  //   user?.modulePermissions,
  //   role,
  //   user?.isSystemAdmin,
  // );
  // const permissionsCaps = resolveModuleCaps(
  //   "permissions" as ModuleKey,
  //   rolePerms.permissions,
  //   user?.modulePermissions,
  //   role,
  //   user?.isSystemAdmin,
  // );
  // const modulePerms = user?.modulePermissions ? Object.entries(user.modulePermissions) : [];

  return (
    <>
      {isParent ? (
        <div className="md:hidden">
          <ParentMobileProfile />
        </div>
      ) : null}
      {isTeacher ? (
        <div className="md:hidden">
          <TeacherMobileProfile />
        </div>
      ) : null}
      <div
        className={cn(
          "px-4 sm:px-6 lg:px-8 py-6 space-y-4 max-w-2xl",
          (isParent || isTeacher) && "hidden md:block",
        )}
      >
        <div data-phone-hide>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-primary">My Profile</h1>
          <p className="text-sm text-muted-foreground mt-1">Your account details and access</p>
        </div>

        <Card className="p-4 sm:p-5 space-y-4">
          <div className="font-semibold text-primary">Your account</div>
          {user ? (
            <div className="flex items-start gap-4">
              <UserAvatarBadge user={user} className="h-16 w-16 text-base" />
              <dl className="text-sm space-y-2 min-w-0 flex-1">
                <div>
                  <dt className="text-muted-foreground text-xs">Name</dt>
                  <dd className="font-medium truncate">{user.name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Email</dt>
                  <dd className="truncate">{user.email}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Role</dt>
                  <dd className="capitalize">{user.role}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not signed in.</p>
          )}
        </Card>

        {/* Permission panels temporarily hidden.
        {modulePerms.length > 0 && (
          <Card className="p-4 space-y-3">
            <div className="font-semibold text-primary">Module permissions</div>
            <div className="space-y-2">
              {modulePerms.map(([moduleName, actions]) => (
                <div key={moduleName} className="text-sm bg-muted/40 rounded p-3">
                  <div className="font-medium text-primary capitalize">{moduleName}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {Array.isArray(actions) && actions.length > 0
                      ? actions.join(", ")
                      : "No actions"}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {(permissionsCaps.canView || catalogCaps.canView) && (
          <Card className="p-4 space-y-2">
            <div className="font-semibold text-primary">Access & permissions</div>
            <div className="flex flex-wrap gap-2">
              {permissionsCaps.canView && (
                <Button variant="outline" size="sm" asChild>
                  <Link to={moduleHref(role, "permissions")}>Open Permissions</Link>
                </Button>
              )}
              {catalogCaps.canView && (
                <Button variant="ghost" size="sm" asChild>
                  <Link to={moduleHref(role, "permission-catalog")}>Permission catalog</Link>
                </Button>
              )}
            </div>
          </Card>
        )}
        */}
      </div>
    </>
  );
};

export default SettingsModule;
