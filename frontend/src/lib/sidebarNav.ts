import type { ComponentType } from "react";
import {
  LayoutDashboard,
  GraduationCap,
  History,
  School,
  Layers,
  BookOpen,
  DoorOpen,
  UserCircle,
  Link2,
  Clock,
  SlidersHorizontal,
  LayoutGrid,
  Table2,
  UserPlus,
  ClipboardList,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarClock,
  Calendar,
  Award,
  Wallet,
  DollarSign,
  Receipt,
  MessageSquare,
  Bell,
  ScanFace,
  // BarChart3, FileText — used by the Reports group (hidden for now)
  FileBadge,
  Users,
  UserCog,
  Shield,
  // KeyRound, // Permissions panel temporarily hidden
  Route,
  ArrowLeftRight,
  Tags,
  BadgePercent,
  Phone,
  HandCoins,
  DatabaseBackup,
  Globe,
  Newspaper,
  Inbox,
  Quote,
  Trophy,
} from "lucide-react";
import type { Role } from "./auth";
import type { ModuleKey } from "./permissions";
import { systemConfigHref } from "./systemConfigMenus";
import { studentManagementHref } from "./studentManagementMenus";
import { timetableHref } from "./timetableMenus";
import { testExamsHref } from "./testExamsMenus";
import { moduleHref } from "./panelMenus";

export type SidebarNavItem = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Module permission required to show this link */
  moduleKey: ModuleKey;
  href: (role: Role) => string;
  /** Require create/edit (not view-only) */
  requireManage?: boolean;
  /** Extra active-path matching beyond exact/prefix href */
  isActive?: (pathname: string, role: Role) => boolean;
  /** Nested links, rendered under this item */
  children?: SidebarNavItem[];
};

export type SidebarNavGroup = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** When true, group renders as a collapsible section */
  collapsible: boolean;
  items: SidebarNavItem[];
};

const p = (role: Role) => `/panel/${role}`;

/** Full panel sidebar — ordered for setup → teaching → ops. */
export const SIDEBAR_NAV: SidebarNavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    collapsible: false,
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        moduleKey: "dashboard",
        href: (role) => moduleHref(role, "dashboard"),
        isActive: (pathname, role) => pathname === p(role),
      },
    ],
  },
  {
    id: "academic-setup",
    label: "Academic Setup",
    icon: GraduationCap,
    collapsible: true,
    items: [
      {
        id: "sessions",
        label: "Sessions",
        icon: GraduationCap,
        moduleKey: "sessions",
        href: (role) => systemConfigHref(role, "academic"),
      },
      {
        id: "session-history",
        label: "Session History",
        icon: History,
        moduleKey: "session-history",
        href: (role) => systemConfigHref(role, "history"),
      },
      {
        id: "classes",
        label: "Classes",
        icon: School,
        moduleKey: "classes",
        href: (role) => studentManagementHref(role, "classes"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/student-management/classes`),
      },
      {
        id: "sections",
        label: "Sections",
        icon: Layers,
        moduleKey: "sections",
        href: (role) => studentManagementHref(role, "sections"),
      },
      {
        id: "subjects",
        label: "Subjects",
        icon: BookOpen,
        moduleKey: "subjects",
        href: (role) => studentManagementHref(role, "subjects"),
      },
      {
        id: "disciplines",
        label: "Disciplines",
        icon: Route,
        moduleKey: "disciplines",
        href: (role) => studentManagementHref(role, "disciplines"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/student-management/disciplines`),
      },
      {
        id: "assessments-config",
        label: "Assessment Catalog",
        icon: ClipboardList,
        moduleKey: "test-catalog",
        href: (role) => systemConfigHref(role, "test-catalog"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/system-config/test-catalog`) ||
          pathname.startsWith(`${p(role)}/system-config/exam-catalog`) ||
          pathname.startsWith(`${p(role)}/system-config/assessments`),
        children: [
          {
            id: "test-catalog",
            label: "Tests",
            icon: ClipboardList,
            moduleKey: "test-catalog",
            href: (role) => systemConfigHref(role, "test-catalog"),
          },
          {
            id: "exam-catalog",
            label: "Exams",
            icon: Award,
            moduleKey: "exam-catalog",
            href: (role) => systemConfigHref(role, "exam-catalog"),
          },
        ],
      },
      {
        id: "rooms",
        label: "Rooms",
        icon: DoorOpen,
        moduleKey: "rooms",
        href: (role) => systemConfigHref(role, "rooms"),
      },
      {
        id: "periods",
        label: "Academy Time Configuration",
        icon: Clock,
        moduleKey: "periods",
        href: (role) => systemConfigHref(role, "periods"),
      },
      {
        id: "timetable-rules",
        label: "Timetable Rules",
        icon: SlidersHorizontal,
        moduleKey: "timetable-rules",
        href: (role) => systemConfigHref(role, "timetable-rules"),
      },
      {
        id: "expense-categories",
        label: "Expense Categories",
        icon: Tags,
        moduleKey: "expense-categories",
        href: (role) => systemConfigHref(role, "expense-categories"),
      },
      {
        id: "concession-categories",
        label: "Concession Discount Categories",
        icon: BadgePercent,
        moduleKey: "concession-categories",
        href: (role) => systemConfigHref(role, "concession-categories"),
      },
      {
        id: "timetable-builder",
        label: "Timetable Builder",
        icon: LayoutGrid,
        moduleKey: "timetable-builder",
        requireManage: true,
        href: (role) => timetableHref(role, "builder"),
      },
      {
        id: "timetable-board",
        label: "Class Board",
        icon: Table2,
        moduleKey: "timetable-board",
        href: (role) => timetableHref(role, "board"),
        isActive: (pathname, role) => pathname.startsWith(`${p(role)}/timetable/board`),
      },
    ],
  },
  {
    id: "student-management",
    label: "Student Management",
    icon: UserPlus,
    collapsible: true,
    items: [
      {
        id: "register-student",
        label: "Register Student",
        icon: UserPlus,
        moduleKey: "student-registration",
        href: (role) => studentManagementHref(role, "registration"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/student-management/registration`),
      },
      {
        id: "students",
        label: "Students",
        icon: GraduationCap,
        moduleKey: "students",
        href: (role) => moduleHref(role, "students"),
      },
      {
        id: "change-section",
        label: "Change Section",
        icon: ArrowLeftRight,
        moduleKey: "change-section",
        requireManage: true,
        href: (role) => studentManagementHref(role, "change-section"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/student-management/change-section`),
      },
      {
        id: "student-timetable",
        label: "Student Timetable",
        icon: CalendarDays,
        moduleKey: "timetable-view",
        href: (role) => timetableHref(role, "view"),
      },
    ],
  },
  {
    id: "teacher-management",
    label: "Teacher Management",
    icon: UserCog,
    collapsible: true,
    items: [
      {
        id: "teachers",
        label: "Teachers",
        icon: UserCircle,
        moduleKey: "teachers",
        href: (role) => systemConfigHref(role, "teachers"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/system-config/teachers`),
      },
      {
        id: "subject-teachers",
        label: "Subject Teachers",
        icon: Link2,
        moduleKey: "subject-teachers",
        href: (role) => systemConfigHref(role, "subject-teachers"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/system-config/subject-teachers`),
      },
    ],
  },
  {
    id: "attendance-leave",
    label: "Attendance & Leave",
    icon: CalendarCheck,
    collapsible: true,
    items: [
      {
        id: "student-attendance",
        label: "Student Attendance",
        icon: ClipboardList,
        moduleKey: "attendance",
        href: (role) => moduleHref(role, "attendance"),
        isActive: (pathname, role) => {
          const base = moduleHref(role, "attendance");
          return pathname === base || pathname.startsWith(`${base}/`);
        },
      },
      {
        id: "staff-attendance",
        label: "Staff Attendance",
        icon: Clock,
        moduleKey: "staff-attendance",
        href: (role) => moduleHref(role, "staff-attendance"),
        isActive: (pathname, role) => {
          const base = moduleHref(role, "staff-attendance");
          return (
            pathname === base ||
            pathname.startsWith(`${base}/`) ||
            pathname.includes("/staff-attendance") ||
            pathname.includes("/teacher-attendance")
          );
        },
      },
      {
        id: "ai-attendance",
        label: "AI Attendance",
        icon: ScanFace,
        moduleKey: "ai-attendance",
        href: (role) => moduleHref(role, "ai-attendance"),
      },
      {
        id: "leave",
        label: "Leave Requests",
        icon: CalendarOff,
        moduleKey: "leave",
        href: (role) => moduleHref(role, "leave"),
      },
    ],
  },
  {
    id: "calendar-holidays",
    label: "Calendar & Holidays",
    icon: Calendar,
    collapsible: true,
    items: [
      {
        id: "academic-calendar",
        label: "Academic Calendar",
        icon: Calendar,
        moduleKey: "academic-calendar",
        href: (role) => moduleHref(role, "academic-calendar"),
      },
      {
        id: "holidays",
        label: "Holidays",
        icon: CalendarDays,
        moduleKey: "holidays",
        href: (role) => moduleHref(role, "holidays"),
      },
    ],
  },
  // Teaching group is for the teacher portal only (see TEACHER_SIDEBAR_NAV).
  {
    id: "examinations",
    label: "Examination",
    icon: Award,
    collapsible: true,
    items: [
      {
        id: "class-tests",
        label: "Test Scheduling",
        icon: ClipboardList,
        moduleKey: "exam-tests",
        href: (role) => testExamsHref(role, "enter-tests"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/enter-tests`),
      },
      {
        id: "term-results",
        label: "Exams",
        icon: Award,
        moduleKey: "exam-term",
        href: (role) => testExamsHref(role, "term-exams"),
      },
      {
        id: "date-sheet",
        label: "Date sheet",
        icon: CalendarDays,
        moduleKey: "exam-date-sheet",
        href: (role) => testExamsHref(role, "date-sheet"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/date-sheet`),
      },
      {
        id: "report-card",
        label: "Report Card",
        icon: FileBadge,
        moduleKey: "exam-report-card",
        href: (role) => testExamsHref(role, "report-card"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/report-card`),
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    icon: Wallet,
    collapsible: true,
    items: [
      {
        id: "finance-dashboard",
        label: "Finance Dashboard",
        icon: LayoutDashboard,
        moduleKey: "finance-dashboard",
        href: (role) => moduleHref(role, "finance-dashboard"),
      },
      {
        id: "fee-structure",
        label: "Fee Structure",
        icon: Wallet,
        moduleKey: "fee-structure",
        href: (role) => studentManagementHref(role, "fees-structure"),
      },
      {
        id: "fee-management",
        label: "Fee Management",
        icon: DollarSign,
        moduleKey: "fees",
        href: (role) => moduleHref(role, "fees"),
      },
      {
        id: "staff-salary",
        label: "Staff Salary",
        icon: DollarSign,
        moduleKey: "salary",
        href: (role) => moduleHref(role, "salary"),
      },
      {
        id: "advances-loans",
        label: "Advances & Loans",
        icon: HandCoins,
        moduleKey: "advances-loans",
        href: (role) => moduleHref(role, "advances-loans"),
      },
      {
        id: "academy-expenses",
        label: "Academy Expenses",
        icon: Receipt,
        moduleKey: "expenses",
        href: (role) => moduleHref(role, "expenses"),
      },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    icon: MessageSquare,
    collapsible: true,
    items: [
      {
        id: "chat",
        label: "Chat",
        icon: MessageSquare,
        moduleKey: "chat",
        href: (role) => moduleHref(role, "chat"),
      },
      {
        id: "announcements",
        label: "Announcements",
        icon: Bell,
        moduleKey: "announcements",
        href: (role) => moduleHref(role, "announcements"),
      },
      {
        id: "parent-meetings",
        label: "Parent Meetings",
        icon: CalendarClock,
        moduleKey: "parent-meetings",
        href: (role) => moduleHref(role, "parent-meetings"),
      },
    ],
  },
  {
    id: "website",
    label: "Website Management",
    icon: Globe,
    collapsible: true,
    items: [
      {
        id: "inquiries",
        label: "Website Inquiries",
        icon: Inbox,
        moduleKey: "inquiries",
        href: (role) => moduleHref(role, "inquiries"),
      },
      {
        id: "faculty",
        label: "Website Faculty",
        icon: GraduationCap,
        moduleKey: "faculty",
        href: (role) => moduleHref(role, "faculty"),
      },
      {
        id: "achievers",
        label: "High Achievers",
        icon: Trophy,
        moduleKey: "achievers",
        href: (role) => moduleHref(role, "achievers"),
      },
      {
        id: "reviews",
        label: "Parent Reviews",
        icon: Quote,
        moduleKey: "reviews",
        href: (role) => moduleHref(role, "reviews"),
      },
      {
        id: "blog",
        label: "Website Blogs",
        icon: Newspaper,
        moduleKey: "blog",
        href: (role) => moduleHref(role, "blog"),
      },
    ],
  },
  // Reporting module (Reports + Datasheets) hidden from sidebar for now
  // {
  //   id: "reports",
  //   label: "Reports",
  //   icon: BarChart3,
  //   collapsible: true,
  //   items: [
      // Reports module hidden for now
      // {
      //   id: "reports",
      //   label: "Reports",
      //   icon: BarChart3,
      //   moduleKey: "reports",
      //   href: (role) => moduleHref(role, "reports"),
      // },
  //     {
  //       id: "datasheets",
  //       label: "Datasheets",
  //       icon: FileText,
  //       moduleKey: "datasheets",
  //       href: (role) => moduleHref(role, "datasheets"),
  //     },
  //   ],
  // },
  {
    id: "administration",
    label: "Administration",
    icon: Users,
    collapsible: true,
    items: [
      {
        id: "parents",
        label: "Parents",
        icon: Users,
        moduleKey: "parents",
        href: (role) => moduleHref(role, "parents"),
      },
      {
        id: "staff",
        label: "Staff",
        icon: UserCog,
        moduleKey: "staff-management",
        href: (role) => moduleHref(role, "staff-management"),
      },
      {
        id: "admins",
        label: "Admins",
        icon: Shield,
        moduleKey: "admins",
        href: (role) => moduleHref(role, "admins"),
      },
      // Permission panel temporarily hidden.
      // {
      //   id: "permissions",
      //   label: "Permissions",
      //   icon: KeyRound,
      //   moduleKey: "permissions",
      //   href: (role) => moduleHref(role, "permissions"),
      // },
      {
        // Shown only to the main admin (resolveModuleCaps gates "backup").
        id: "backup",
        label: "Database Backup",
        icon: DatabaseBackup,
        moduleKey: "backup",
        href: (role) => moduleHref(role, "backup"),
      },
    ],
  },
];

/** Teacher portal sidebar — only modules from the Teacher RBAC defaults (+ admin overrides). */
export const TEACHER_SIDEBAR_NAV: SidebarNavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    collapsible: false,
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        moduleKey: "dashboard",
        href: (role) => moduleHref(role, "dashboard"),
        isActive: (pathname, role) => pathname === `/panel/${role}`,
      },
    ],
  },
  {
    id: "teaching",
    label: "Teaching",
    icon: BookOpen,
    collapsible: true,
    items: [
      {
        id: "my-students",
        label: "My Students",
        icon: GraduationCap,
        moduleKey: "students",
        href: (role) => moduleHref(role, "students"),
      },
      {
        id: "my-classes",
        label: "My Classes",
        icon: School,
        moduleKey: "my-classes",
        href: (role) => moduleHref(role, "my-classes"),
      },
      {
        id: "my-subjects",
        label: "My Subjects",
        icon: BookOpen,
        moduleKey: "my-subjects",
        href: (role) => moduleHref(role, "my-subjects"),
      },
      {
        id: "timetable-mine",
        label: "Timetable",
        icon: Calendar,
        moduleKey: "timetable-view",
        href: (role) => timetableHref(role, "mine"),
      },
      {
        id: "academic-calendar",
        label: "Academic Calendar",
        icon: Calendar,
        moduleKey: "academic-calendar",
        href: (role) => moduleHref(role, "academic-calendar"),
      },
      // Coming-soon placeholders — hidden from teacher sidebar for now
      // {
      //   id: "homework",
      //   label: "Homework / Assignments",
      //   icon: BookOpen,
      //   moduleKey: "homework",
      //   href: (role) => moduleHref(role, "homework"),
      // },
      // {
      //   id: "study-materials",
      //   label: "Study Materials",
      //   icon: BookOpen,
      //   moduleKey: "study-materials",
      //   href: (role) => moduleHref(role, "study-materials"),
      // },
      // {
      //   id: "lesson-plans",
      //   label: "Lesson Plans",
      //   icon: BookOpen,
      //   moduleKey: "lesson-plans",
      //   href: (role) => moduleHref(role, "lesson-plans"),
      // },
      // {
      //   id: "student-progress",
      //   label: "Student Progress",
      //   icon: BarChart3,
      //   moduleKey: "student-progress",
      //   href: (role) => moduleHref(role, "student-progress"),
      // },
      {
        id: "attendance",
        label: "Attendance",
        icon: ClipboardList,
        moduleKey: "attendance",
        href: (role) => moduleHref(role, "attendance"),
      },
    ],
  },
  {
    id: "examinations",
    label: "Examination",
    icon: Award,
    collapsible: true,
    items: [
      {
        id: "class-tests",
        label: "Tests & Marks",
        icon: ClipboardList,
        moduleKey: "exam-tests",
        href: (role) => testExamsHref(role, "enter-tests"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/enter-tests`),
      },
      {
        id: "term-results",
        label: "Exams",
        icon: Award,
        moduleKey: "exam-term",
        href: (role) => testExamsHref(role, "term-exams"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/term-exams`),
      },
      {
        id: "date-sheet",
        label: "Date sheet",
        icon: CalendarDays,
        moduleKey: "exam-date-sheet",
        href: (role) => testExamsHref(role, "date-sheet"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/date-sheet`),
      },
      {
        id: "report-card",
        label: "Report Card",
        icon: FileBadge,
        moduleKey: "exam-report-card",
        href: (role) => testExamsHref(role, "report-card"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/report-card`),
      },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    icon: MessageSquare,
    collapsible: true,
    items: [
      {
        id: "chat",
        label: "Messages",
        icon: MessageSquare,
        moduleKey: "chat",
        href: (role) => moduleHref(role, "chat"),
      },
      {
        id: "announcements",
        label: "Notice Board",
        icon: Bell,
        moduleKey: "announcements",
        href: (role) => moduleHref(role, "announcements"),
      },
      // Coming-soon placeholders — hidden from teacher sidebar for now
      // {
      //   id: "behaviour",
      //   label: "Behaviour / Discipline",
      //   icon: ClipboardList,
      //   moduleKey: "behaviour",
      //   href: (role) => moduleHref(role, "behaviour"),
      // },
      {
        id: "parent-meetings",
        label: "Parent Meetings",
        icon: Users,
        moduleKey: "parent-meetings",
        href: (role) => moduleHref(role, "parent-meetings"),
      },
    ],
  },
  // Coming-soon placeholders — Resources group hidden until modules are built
  // {
  //   id: "resources",
  //   label: "Resources",
  //   icon: Calendar,
  //   collapsible: true,
  //   items: [
  //     {
  //       id: "online-classes",
  //       label: "Online Classes",
  //       icon: LayoutGrid,
  //       moduleKey: "online-classes",
  //       href: (role) => moduleHref(role, "online-classes"),
  //     },
  //     {
  //       id: "library",
  //       label: "Library",
  //       icon: BookOpen,
  //       moduleKey: "library",
  //       href: (role) => moduleHref(role, "library"),
  //     },
  //     {
  //       id: "school-calendar",
  //       label: "School Calendar",
  //       icon: CalendarDays,
  //       moduleKey: "school-calendar",
  //       href: (role) => moduleHref(role, "school-calendar"),
  //     },
  //     {
  //       id: "notifications",
  //       label: "Notifications",
  //       icon: Bell,
  //       moduleKey: "notifications",
  //       href: (role) => moduleHref(role, "notifications"),
  //     },
  //   ],
  // },
  {
    id: "account-tools",
    label: "My Account",
    icon: UserCircle,
    collapsible: true,
    items: [
      {
        id: "profile",
        label: "My Profile",
        icon: UserCircle,
        moduleKey: "settings",
        href: (role) => moduleHref(role, "settings"),
      },
      {
        id: "leave",
        label: "Leave Requests",
        icon: CalendarOff,
        moduleKey: "leave",
        href: (role) => moduleHref(role, "leave"),
      },
      {
        id: "staff-attendance",
        label: "My Attendance",
        icon: Clock,
        moduleKey: "staff-attendance",
        href: (role) => moduleHref(role, "staff-attendance"),
        isActive: (pathname, role) => {
          const base = moduleHref(role, "staff-attendance");
          return (
            pathname === base ||
            pathname.startsWith(`${base}/`) ||
            pathname.includes("/staff-attendance")
          );
        },
      },
    ],
  },
];

/** Parent portal sidebar — children, schedule, exams, messaging. */
export const PARENT_SIDEBAR_NAV: SidebarNavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    collapsible: false,
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        moduleKey: "dashboard",
        href: (role) => moduleHref(role, "dashboard"),
        isActive: (pathname, role) => pathname === p(role),
      },
    ],
  },
  {
    id: "my-children",
    label: "My Children",
    icon: GraduationCap,
    collapsible: true,
    items: [
      {
        id: "students",
        label: "My Children",
        icon: GraduationCap,
        moduleKey: "students",
        href: (role) => moduleHref(role, "students"),
      },
      {
        id: "student-attendance",
        label: "Attendance",
        icon: ClipboardList,
        moduleKey: "attendance",
        href: (role) => moduleHref(role, "attendance"),
      },
      {
        id: "student-timetable",
        label: "Timetable",
        icon: CalendarDays,
        moduleKey: "timetable-view",
        href: (role) => timetableHref(role, "view"),
      },
      {
        id: "academic-calendar",
        label: "Academic Calendar",
        icon: Calendar,
        moduleKey: "academic-calendar",
        href: (role) => moduleHref(role, "academic-calendar"),
      },
    ],
  },
  {
    id: "examinations",
    label: "Exam and Results",
    icon: Award,
    collapsible: true,
    items: [
      {
        id: "term-results",
        label: "Exam and Results",
        icon: Award,
        moduleKey: "exam-term",
        href: (role) => testExamsHref(role, "term-exams"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/exams/term-exams`) ||
          pathname.startsWith(`${p(role)}/exams/enter-tests`),
      },
      {
        id: "date-sheet",
        label: "Date Sheet",
        icon: CalendarDays,
        moduleKey: "exam-date-sheet",
        href: (role) => testExamsHref(role, "date-sheet"),
        isActive: (pathname, role) => pathname.startsWith(`${p(role)}/exams/date-sheet`),
      },
      {
        id: "report-card",
        label: "Report Card",
        icon: FileBadge,
        moduleKey: "exam-report-card",
        href: (role) => testExamsHref(role, "report-card"),
        isActive: (pathname, role) => pathname.startsWith(`${p(role)}/exams/report-card`),
      },
    ],
  },
  {
    id: "communication",
    label: "Communication",
    icon: MessageSquare,
    collapsible: true,
    items: [
      {
        id: "chat",
        label: "Chat",
        icon: MessageSquare,
        moduleKey: "chat",
        href: (role) => moduleHref(role, "chat"),
      },
      {
        id: "announcements",
        label: "Announcements",
        icon: Bell,
        moduleKey: "announcements",
        href: (role) => moduleHref(role, "announcements"),
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: Bell,
        moduleKey: "notifications",
        href: (role) => moduleHref(role, "notifications"),
      },
      {
        id: "parent-meetings",
        label: "Meet a Teacher",
        icon: CalendarClock,
        moduleKey: "parent-meetings",
        href: (role) => moduleHref(role, "parent-meetings"),
      },
      {
        id: "leave",
        label: "Leave Requests",
        icon: CalendarOff,
        moduleKey: "leave",
        href: (role) => moduleHref(role, "leave"),
      },
      {
        id: "contact",
        label: "Contact Us",
        icon: Phone,
        moduleKey: "contact",
        href: (role) => moduleHref(role, "contact"),
      },
    ],
  },
];

/** Accountant portal sidebar — finance-focused modules from accountant RBAC defaults. */
export const ACCOUNTANT_SIDEBAR_NAV: SidebarNavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    collapsible: false,
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        icon: LayoutDashboard,
        moduleKey: "dashboard",
        href: (role) => moduleHref(role, "dashboard"),
        isActive: (pathname, role) => pathname === `/panel/${role}`,
      },
    ],
  },
  {
    id: "students",
    label: "Students",
    icon: GraduationCap,
    collapsible: true,
    items: [
      {
        id: "register-student",
        label: "Register Student",
        icon: UserPlus,
        moduleKey: "student-registration",
        href: (role) => studentManagementHref(role, "registration"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/student-management/registration`),
      },
      {
        id: "change-section",
        label: "Change Section",
        icon: ArrowLeftRight,
        moduleKey: "change-section",
        requireManage: true,
        href: (role) => studentManagementHref(role, "change-section"),
        isActive: (pathname, role) =>
          pathname.startsWith(`${p(role)}/student-management/change-section`),
      },
      {
        id: "students",
        label: "Students",
        icon: GraduationCap,
        moduleKey: "students",
        href: (role) => moduleHref(role, "students"),
      },
      {
        id: "student-attendance",
        label: "Student Attendance",
        icon: ClipboardList,
        moduleKey: "attendance",
        href: (role) => moduleHref(role, "attendance"),
      },
    ],
  },
  {
    id: "finance",
    label: "Finance",
    icon: Wallet,
    collapsible: true,
    items: [
      {
        id: "finance-dashboard",
        label: "Finance Dashboard",
        icon: LayoutDashboard,
        moduleKey: "finance-dashboard",
        href: (role) => moduleHref(role, "finance-dashboard"),
      },
      {
        id: "fee-structure",
        label: "Fee Structure",
        icon: Wallet,
        moduleKey: "fee-structure",
        href: (role) => studentManagementHref(role, "fees-structure"),
      },
      {
        id: "fee-management",
        label: "Fee Management",
        icon: DollarSign,
        moduleKey: "fees",
        href: (role) => moduleHref(role, "fees"),
      },
      {
        id: "staff-salary",
        label: "Staff Salary",
        icon: DollarSign,
        moduleKey: "salary",
        href: (role) => moduleHref(role, "salary"),
      },
      {
        id: "advances-loans",
        label: "Advances & Loans",
        icon: HandCoins,
        moduleKey: "advances-loans",
        href: (role) => moduleHref(role, "advances-loans"),
      },
      {
        id: "academy-expenses",
        label: "Academy Expenses",
        icon: Receipt,
        moduleKey: "expenses",
        href: (role) => moduleHref(role, "expenses"),
      },
    ],
  },
  // Reporting module (Reports + Datasheets) hidden from sidebar for now
  // {
  //   id: "reports",
  //   label: "Reports",
  //   icon: BarChart3,
  //   collapsible: true,
  //   items: [
      // Reports module hidden for now
      // {
      //   id: "reports",
      //   label: "Reports",
      //   icon: BarChart3,
      //   moduleKey: "reports",
      //   href: (role) => moduleHref(role, "reports"),
      // },
  //     {
  //       id: "datasheets",
  //       label: "Datasheets",
  //       icon: FileText,
  //       moduleKey: "datasheets",
  //       href: (role) => moduleHref(role, "datasheets"),
  //     },
  //   ],
  // },
  {
    id: "communication",
    label: "Communication",
    icon: MessageSquare,
    collapsible: true,
    items: [
      {
        id: "chat",
        label: "Chat",
        icon: MessageSquare,
        moduleKey: "chat",
        href: (role) => moduleHref(role, "chat"),
      },
    ],
  },
  {
    id: "resources",
    label: "Resources",
    icon: Calendar,
    collapsible: true,
    items: [
      {
        id: "academic-calendar",
        label: "Academic Calendar",
        icon: Calendar,
        moduleKey: "academic-calendar",
        href: (role) => moduleHref(role, "academic-calendar"),
      },
      {
        id: "school-calendar",
        label: "School Calendar",
        icon: CalendarDays,
        moduleKey: "school-calendar",
        href: (role) => moduleHref(role, "school-calendar"),
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: Bell,
        moduleKey: "notifications",
        href: (role) => moduleHref(role, "notifications"),
      },
    ],
  },
  {
    id: "account-tools",
    label: "My Account",
    icon: UserCircle,
    collapsible: true,
    items: [
      {
        id: "profile",
        label: "My Profile",
        icon: UserCircle,
        moduleKey: "settings",
        href: (role) => moduleHref(role, "settings"),
      },
      {
        id: "leave",
        label: "Leave Requests",
        icon: CalendarOff,
        moduleKey: "leave",
        href: (role) => moduleHref(role, "leave"),
      },
      {
        id: "staff-attendance",
        label: "My Attendance",
        icon: Clock,
        moduleKey: "staff-attendance",
        href: (role) => moduleHref(role, "staff-attendance"),
        isActive: (pathname, role) => {
          const base = moduleHref(role, "staff-attendance");
          return (
            pathname === base ||
            pathname.startsWith(`${base}/`) ||
            pathname.includes("/staff-attendance")
          );
        },
      },
    ],
  },
];

export function sidebarNavForRole(role: Role): SidebarNavGroup[] {
  if (role === "teacher") return TEACHER_SIDEBAR_NAV;
  if (role === "accountant") return ACCOUNTANT_SIDEBAR_NAV;
  if (role === "parent") return PARENT_SIDEBAR_NAV;
  return SIDEBAR_NAV;
}

export function navItemIsActive(item: SidebarNavItem, pathname: string, role: Role): boolean {
  if (item.isActive) return item.isActive(pathname, role);
  const href = item.href(role);
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function groupIsOpen(group: SidebarNavGroup, pathname: string, role: Role): boolean {
  return group.items.some((item) => navItemIsActive(item, pathname, role));
}

/** Primary destinations for the mobile bottom tab bar (order matters).
 * Admin uses sidebar *group* ids (main menu). Other roles use item ids. */
export const MOBILE_PRIMARY_NAV_IDS: Record<Role, string[]> = {
  admin: [
    "dashboard",
    "academic-setup",
    "student-management",
    "teacher-management",
    "finance",
    "administration",
  ],
  accountant: ["dashboard", "students", "fee-management", "academy-expenses", "chat"],
  teacher: ["dashboard", "my-classes", "attendance", "chat", "class-tests"],
  non_teaching_staff: ["dashboard"],
  parent: ["dashboard", "students", "student-attendance", "term-results", "chat"],
  student: ["dashboard", "student-timetable", "exams", "chat", "announcements"],
};

/** Admin mobile main-menu group ids (must match SIDEBAR_NAV groups). */
export const ADMIN_MOBILE_GROUP_IDS = [
  "dashboard",
  "academic-setup",
  "student-management",
  "teacher-management",
  "finance",
  "administration",
] as const;

/** Flatten sidebar items in nav order for lookup by id. */
export function flattenSidebarNav(role: Role): SidebarNavItem[] {
  const seen = new Set<string>();
  const out: SidebarNavItem[] = [];
  for (const group of sidebarNavForRole(role)) {
    for (const item of group.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}
