import { getApiRoot, parseJson } from "@/lib/api";
import { authedFetch } from "@/lib/auth";

/** Extra sections of the website Faculty page. Same keys as the backend model. */
export const FACULTY_GROUPS = { leadership: "Leadership", council: "Mentors & Academic Council" } as const;
export type FacultyGroup = keyof typeof FACULTY_GROUPS;
export const FACULTY_GROUP_KEYS = Object.keys(FACULTY_GROUPS) as FacultyGroup[];

/** Subjects in display order. Any other subject added by the admin comes after these. */
const SUBJECT_ORDER = [
  "Physics",
  "Biology",
  "English",
  "Chemistry",
  "Mathematics",
  "Computer Science",
  "Islamiat",
  "Urdu",
  "Pakistan Studies",
  "Economics & Statistics",
  "Biotechnology",
];

/** Person as website visitors see them. The server sends them in display order. */
export interface PublicTeacher {
  _id: string;
  name: string;
  subjects: string[];
  group: "" | FacultyGroup;
  /** Title in the leadership or council, e.g. "Vice Principal". */
  role: string;
  note: string;
  /** /uploads/website/... or empty; visitors load it through `publicPhotoUrl`. */
  photo?: string;
}
export interface WebsiteTeacher extends PublicTeacher {
  visible: boolean;
}
export type TeacherInput = Omit<WebsiteTeacher, "_id">;

/** The usual subjects, then any others used in the list. */
export const allSubjects = (people: PublicTeacher[]) => [...new Set([...SUBJECT_ORDER, ...people.flatMap((p) => p.subjects)])];

/** Subjects that have teachers, in display order. */
export const groupBySubject = <T extends PublicTeacher>(people: T[]) =>
  allSubjects(people)
    .map((subject) => ({ subject, teachers: people.filter((p) => p.subjects.includes(subject)) }))
    .filter((s) => s.teachers.length);

async function read<T>(res: Response): Promise<T> {
  const body = await parseJson<{ data?: T; message?: string; details?: string[] }>(res);
  if (!res.ok) throw new Error(body.details?.[0] || body.message || `Request failed (${res.status})`);
  return body.data as T;
}

export const FACULTY_KEY = ["website-faculty"];
export const PUBLIC_FACULTY_KEY = ["public-faculty"];

export const fetchPublicFaculty = async () => read<PublicTeacher[]>(await fetch(`${getApiRoot()}/public/faculty`));
export const fetchFaculty = async () => read<WebsiteTeacher[]>(await authedFetch("/faculty"));
/** Adds a person, or updates one when `id` is given. */
export const saveTeacher = async (input: Partial<TeacherInput>, id?: string) =>
  read<WebsiteTeacher>(
    await authedFetch(id ? `/faculty/${id}` : "/faculty", { method: id ? "PATCH" : "POST", body: JSON.stringify(input) }),
  );
/** Two people change places on the page. */
export const swapTeachers = async (first: string, second: string) =>
  read<{ moved: true }>(await authedFetch("/faculty/swap", { method: "POST", body: JSON.stringify({ first, second }) }));
export const deleteTeacher = async (id: string) =>
  read<{ deleted: true }>(await authedFetch(`/faculty/${id}`, { method: "DELETE" }));
