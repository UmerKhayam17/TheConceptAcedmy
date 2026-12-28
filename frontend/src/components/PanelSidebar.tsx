import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ShieldCheck,
  Calculator,
  BriefcaseBusiness,
  GraduationCap,
  Users,
  LogOut,
  Home,
  School,
  ChevronDown,
} from "lucide-react";
import { fetchAcademyStudents } from "@/lib/studentManagementApi";
import { injectParentChildrenIntoSidebar } from "@/lib/parentSidebarChildren";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
} from "@/components/ui/sheet";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Role, SessionUser, logout, panelPathFor } from "@/lib/auth";
import { usePermissions } from "@/hooks/usePermissions";
import { applyBackendModulePermissions, resolveModuleCaps } from "@/lib/permissions";
import {
  sidebarNavForRole,
  groupIsOpen,
  navItemIsActive,
  type SidebarNavGroup,
  type SidebarNavItem,
} from "@/lib/sidebarNav";
import { fetchNewInquiryCount, NEW_INQUIRIES_KEY } from "@/lib/inquiryApi";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo.png";
import ParentMobileSidebar from "@/components/modules/parent/ParentMobileSidebar";
import TeacherMobileSidebar from "@/components/modules/teacher/TeacherMobileSidebar";

const roleHeader: Record<Role, { title: string; Icon: React.ComponentType<{ className?: string }> }> = {
  admin: { title: "Administrator", Icon: ShieldCheck },
  accountant: { title: "Accountant", Icon: Calculator },
  teacher: { title: "Teacher", Icon: GraduationCap },
  non_teaching_staff: { title: "Staff", Icon: BriefcaseBusiness },
  parent: { title: "Parent", Icon: Users },
  student: { title: "Student", Icon: School },
};

/** Red number of things waiting, e.g. new website inquiries. */
const WaitingBadge = ({ count, active }: { count: number; active?: boolean }) =>
  count > 0 ? (
    <span
      aria-label={`${count} waiting for a reply`}
      className={cn(
        "ml-auto flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1 !text-[10px] font-bold leading-none",
        active ? "bg-white text-primary" : "bg-[#E53935] text-white",
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  ) : null;

function activeCollapsibleGroupId(
  groups: SidebarNavGroup[],
  pathname: string,
  role: Role,
): string | null {
  const match = groups.find((group) => group.collapsible && groupIsOpen(group, pathname, role));
  return match?.id ?? null;
}

/**
 * Picks the sidebar variant. Kept as a separate wrapper so each variant has a fixed set of
 * hooks: `isMobile` flips after the first render, and an early return inside one component
 * would change its hook count ("Rendered fewer hooks than expected").
 */
const PanelSidebar = ({ user }: { user: SessionUser }) => {
  const { isMobile } = useSidebar();
  if (user.role === "parent" && isMobile) return <ParentMobileSidebarSheet user={user} />;
  if (user.role === "teacher" && isMobile) return <ParentMobileSidebarSheet user={user} />;
  return <PanelSidebarMain user={user} />;
};

const ParentMobileSidebarSheet = ({ user }: { user: SessionUser }) => {
  const { openMobile, setOpenMobile } = useSidebar();
  return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetPortal>
          <SheetOverlay className="bg-[#4B5563]/45" />
          <SheetPrimitive.Content
            className={cn(
              "fixed inset-y-0 left-0 z-[60] flex h-dvh max-h-dvh w-[min(22rem,86vw)] min-h-0 flex-col overflow-hidden border-0 p-0 shadow-xl outline-none",
              "bg-transparent data-[state=closed]:animate-out data-[state=open]:animate-in",
              "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left",
              "data-[state=closed]:duration-300 data-[state=open]:duration-500",
            )}
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Account menu</SheetTitle>
              <SheetDescription>{user.role === "teacher" ? "Teacher" : "Parent"} account and menu</SheetDescription>
            </SheetHeader>
            {user.role === "teacher" ? (
              <TeacherMobileSidebar user={user} onClose={() => setOpenMobile(false)} />
            ) : (
              <ParentMobileSidebar
                user={user}
                onClose={() => {
                  setOpenMobile(false);
                }}
              />
            )}
          </SheetPrimitive.Content>
        </SheetPortal>
      </Sheet>
  );
};

const PanelSidebarMain = ({ user }: { user: SessionUser }) => {
  const { state, isMobile, openMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const { pathname } = useLocation();
  const head = roleHeader[user.role];
  const HeadIcon = head.Icon;
  const { perms } = usePermissions();
  const rolePerms = applyBackendModulePermissions(
    perms[user.role],
    user.modulePermissions,
    user.role,
    user.isSystemAdmin,
  );
  const rootPath = panelPathFor(user.role);
  /** Accordion: only one top-level sidebar section open at a time. */
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);

  const canView = (item: SidebarNavItem) => {
    if (item.moduleKey === "dashboard") return true;
    const caps = resolveModuleCaps(
      item.moduleKey,
      rolePerms[item.moduleKey],
      user.modulePermissions,
      user.role,
      user.isSystemAdmin,
    );
    if (!caps.canView) return false;
    if (item.requireManage && !(caps.canEdit || caps.canCreate)) return false;
    // My Schedule is mainly for teachers (and managers who teach)
    if (item.id === "my-schedule" && user.role !== "teacher" && !(caps.canEdit || caps.canCreate)) {
      return false;
    }
    return true;
  };

  const { data: parentStudents = [] } = useQuery({
    queryKey: ["parent-dashboard-children", user.id],
    queryFn: async () => {
      const { students } = await fetchAcademyStudents({ limit: 100 });
      return students;
    },
    enabled: user.role === "parent",
    staleTime: 60_000,
  });

  const visibleGroups = useMemo(() => {
    let groups: SidebarNavGroup[] = sidebarNavForRole(user.role)
      .map((group) => ({
        ...group,
        items: group.items.filter(canView).map((item) => ({
          ...item,
          children: item.children?.filter(canView),
        })),
      }))
      .filter((group) => group.items.length > 0);

    if (user.role === "parent") {
      groups = injectParentChildrenIntoSidebar(
        groups,
        parentStudents.map((s) => ({ _id: s._id, studentName: s.studentName })),
      );
    }
    return groups;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.role, user.modulePermissions, user.isSystemAdmin, perms, parentStudents]);

  const seesInquiries = visibleGroups.some((g) => g.items.some((i) => i.id === "inquiries"));
  const { data: newInquiries = 0 } = useQuery({
    queryKey: NEW_INQUIRIES_KEY,
    queryFn: fetchNewInquiryCount,
    enabled: seesInquiries,
    refetchOnMount: "always",
    refetchInterval: 60_000,
  });
  const waiting = (item: SidebarNavItem) => (seesInquiries && item.id === "inquiries" ? newInquiries : 0);

  // Only sync the open accordion section when the route changes.
  // Do not depend on `visibleGroups` — its identity changes often and would
  // snap the menu back to the route-matched section, blocking other modules.
  useEffect(() => {
    setOpenGroupId(activeCollapsibleGroupId(visibleGroups, pathname, user.role));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathname/role only
  }, [pathname, user.role]);

  const activeLinkClass =
    "!bg-primary !text-primary-foreground font-semibold shadow-sm hover:!bg-primary hover:!text-primary-foreground [&>svg]:!text-primary-foreground data-[active=true]:!bg-primary data-[active=true]:!text-primary-foreground";

  const renderLink = (item: SidebarNavItem, compact = false) => {
    const href = item.href(user.role);
    const active = navItemIsActive(item, pathname, user.role);
    const Icon = item.icon;
    if (item.children?.length) {
      const childActive = item.children.some((child) => navItemIsActive(child, pathname, user.role));
      return (
        <SidebarMenuSubItem key={`${item.id}-${childActive ? "on" : "off"}`}>
          <Collapsible defaultOpen={childActive} className="group/nested">
            <CollapsibleTrigger className="flex h-8 w-full min-w-0 items-center gap-2 overflow-hidden rounded-md px-2 text-sm text-sidebar-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              <ChevronDown className="ml-auto h-3 w-3 shrink-0 transition-transform group-data-[state=open]/nested:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <SidebarMenuSub className="mx-0 ml-2 border-l border-sidebar-border pl-2 py-0.5 gap-0.5">
                {item.children.map((child) => renderLink(child, true))}
              </SidebarMenuSub>
            </CollapsibleContent>
          </Collapsible>
        </SidebarMenuSubItem>
      );
    }
    if (compact) {
      return (
        <SidebarMenuSubItem key={item.id}>
          <SidebarMenuSubButton
            asChild
            isActive={active}
            className={cn("h-8 text-sm", active && activeLinkClass)}
          >
            <NavLink to={href} end={item.id === "dashboard"}>
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              <WaitingBadge count={waiting(item)} active={active} />
            </NavLink>
          </SidebarMenuSubButton>
        </SidebarMenuSubItem>
      );
    }
    return (
      <SidebarMenuItem key={item.id}>
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={item.label}
          className={cn("h-9", active && activeLinkClass)}
        >
          <NavLink to={href} end={item.id === "dashboard"}>
            <Icon className="h-4 w-4 shrink-0" />
            <span className="text-[15px] truncate">{item.label}</span>
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const renderCollapsibleGroup = (group: SidebarNavGroup) => {
    const GroupIcon = group.icon;
    const isOpen = openGroupId === group.id;
    return (
      <Collapsible
        key={group.id}
        open={isOpen}
        onOpenChange={(nextOpen) => setOpenGroupId(nextOpen ? group.id : null)}
        className="group/collapsible"
      >
        <SidebarMenuItem>
          <CollapsibleTrigger asChild>
            <SidebarMenuButton
              tooltip={group.label}
              className={cn(
                "!h-9 min-h-9 py-1.5 items-center overflow-hidden [&>span]:truncate [&>span]:text-[15px]",
                "group-data-[state=open]/collapsible:bg-sidebar-accent/50",
              )}
            >
              <GroupIcon className="h-4 w-4 shrink-0" />
              <span>{group.label}</span>
              {isOpen ? null : <WaitingBadge count={group.items.reduce((sum, item) => sum + waiting(item), 0)} />}
              <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 transition-transform group-data-[state=open]/collapsible:rotate-180" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <SidebarMenuSub className="mx-0 ml-2 border-l border-sidebar-border pl-2.5 py-1 gap-0.5">
              {group.items.map((item) => renderLink(item, true))}
            </SidebarMenuSub>
          </CollapsibleContent>
        </SidebarMenuItem>
      </Collapsible>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border p-0">
        <Link to={rootPath} className="flex items-center gap-2.5 px-2 py-2.5">
          <img src={logo} alt="The Concept Academy" className="h-8 w-8 rounded bg-background p-0.5 shrink-0" />
          {!collapsed && (
            <div className="leading-tight min-w-0">
              <div className="font-display text-sm font-bold truncate">The Concept Academy</div>
              <div className="text-[10px] uppercase tracking-wide text-sidebar-foreground/60 truncate">
                {head.title}
              </div>
            </div>
          )}
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-0 py-1">
        {visibleGroups.map((group, index) => (
          <div key={group.id}>
            {index > 0 && <SidebarSeparator className="mx-2 my-1" />}
            <SidebarGroup className="p-1">
              {!group.collapsible && group.id !== "dashboard" && (
                <SidebarGroupLabel className="h-6 px-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">
                  {group.label}
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {group.collapsible
                    ? renderCollapsibleGroup(group)
                    : group.items.map((item) => renderLink(item, false))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </div>
        ))}

        <SidebarSeparator className="mx-2 my-1" />
        <SidebarGroup className="p-1">
          <SidebarGroupLabel className="h-6 px-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">
            Account
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-0.5">
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="Back to website" className="h-8">
                  <Link to="/">
                    <Home className="h-4 w-4" />
                    <span className="text-sm">Website</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton onClick={() => void logout()} tooltip="Sign out" className="h-8">
                  <LogOut className="h-4 w-4" />
                  <span className="text-sm">Sign out</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-0">
        <div className="flex items-center gap-2.5 px-2 py-2 min-w-0">
          <div className="h-7 w-7 rounded-full bg-accent/20 grid place-items-center shrink-0">
            <HeadIcon className="h-3.5 w-3.5 text-accent" />
          </div>
          {!collapsed && (
            <div className="leading-tight min-w-0">
              <div className="text-xs font-semibold truncate">{user.name}</div>
              <div className="text-[10px] text-sidebar-foreground/60 truncate">{user.email}</div>
            </div>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
};

export default PanelSidebar;
