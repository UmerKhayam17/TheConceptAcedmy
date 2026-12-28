import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, BookOpenCheck, HeartHandshake, Lightbulb, Loader2, Presentation, Quote, Search, Target, Users, X } from "lucide-react";
import SEO from "@/components/SEO";
import PageHeader from "@/components/PageHeader";
import SectionHeading from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fetchPublicFaculty, groupBySubject, PUBLIC_FACULTY_KEY, type PublicTeacher } from "@/lib/facultyApi";
import { matchesPanelSearch } from "@/lib/panelSearch";
import { cn } from "@/lib/utils";
import { publicPhotoUrl } from "@/lib/websitePhoto";

/** All subjects and the role of a person, e.g. "Physics · Founder & CEO". */
const fullLine = (p: PublicTeacher) => [...p.subjects, p.role].filter(Boolean).join(" · ");

/** Teachers of the chosen subject (or everyone, teachers first) that match the search. */
function findTeachers(people: PublicTeacher[], subject: string, search: string) {
  const list = subject
    ? people.filter((p) => p.subjects.includes(subject))
    : [...people.filter((p) => p.subjects.length), ...people.filter((p) => !p.subjects.length)];
  return list
    .map((person) => ({ person, line: subject || fullLine(person) }))
    .filter(({ person, line }) => !search.trim() || matchesPanelSearch(search, person.name, line));
}

/** From the brochure's "Faculty Excellence", "Student-Centered Growth" and "Progressive Teaching" lists. */
const excellence = [
  { icon: BookOpenCheck, title: "Subject Specialists", text: "Highly experienced specialists teach their own subject, building strong concepts for board exams and entry tests." },
  { icon: Target, title: "Focused on Results", text: "Goal-oriented academic planning, regular tests and detailed performance analysis help every student improve." },
  { icon: Lightbulb, title: "Modern Teaching Methods", text: "Trained in modern pedagogy, our teachers use visual aids, animations, simulations and AI tools to make concepts clear." },
  { icon: Users, title: "Individual Attention", text: "Limited class strength allows teachers to give each student personal mentorship and guidance." },
  { icon: HeartHandshake, title: "Supportive Environment", text: "Approachable teachers and a safe, disciplined and positive atmosphere where students can learn with confidence." },
  { icon: Presentation, title: "Continuous Development", text: "Regular faculty development workshops and training programs keep our teaching standards high." },
];

const isPrincipal = (p: PublicTeacher) => /\bprincipal\b/i.test(p.role) && !/\bvice\b/i.test(p.role);

const initials = (name: string) =>
  name
    .replace(/^((Prof|Dr|Mr|Ms|Mrs|M)\.?\s+)+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

/** Square photo, or the initials when there is no photo. */
const Portrait = ({ person, line, className }: { person: PublicTeacher; line: string; className: string }) =>
  person.photo ? (
    <img
      src={publicPhotoUrl(person.photo)}
      alt={`${person.name}, ${line}`}
      loading="lazy"
      width={640}
      height={640}
      className={cn("object-cover", className)}
    />
  ) : (
    <div aria-hidden className={cn("grid place-items-center bg-primary font-display text-4xl font-bold text-primary-foreground", className)}>
      {initials(person.name)}
    </div>
  );

const PersonCard = ({ person, line }: { person: PublicTeacher; line: string }) => (
  <article className="group w-[calc(50%-0.375rem)] sm:w-72 overflow-hidden rounded-2xl border border-border bg-card text-center shadow-card hover:shadow-elegant hover:-translate-y-1 transition-smooth">
    <div className="aspect-square overflow-hidden bg-secondary">
      <Portrait person={person} line={line} className="h-full w-full transition-smooth duration-500 group-hover:scale-105" />
    </div>
    <div className="px-3 py-4 sm:px-4 sm:py-5">
      <h3 className="font-display text-base sm:text-lg font-semibold leading-snug text-primary break-words">{person.name}</h3>
      <p className="mt-1 text-xs sm:text-sm font-medium text-accent">{line}</p>
      {person.note && <p className="mt-1 text-xs text-muted-foreground">{person.note}</p>}
    </div>
  </article>
);

const Row = ({ children }: { children: React.ReactNode }) => (
  <div className="flex flex-wrap justify-center gap-3 sm:gap-6">{children}</div>
);

const GroupTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="font-display text-3xl md:text-4xl font-bold text-primary text-center mb-10">{children}</h2>
);

/** Radix Select does not allow an empty value. */
const ALL = "all";

/** Search box and subject filter in one bar; stays under the menu while the teachers scroll. */
const TeacherFilter = ({
  subjects,
  subject,
  search,
  onSubject,
  onSearch,
}: {
  subjects: string[];
  subject: string;
  search: string;
  onSubject: (subject: string) => void;
  onSearch: (search: string) => void;
}) => (
  <div role="search" aria-label="Find teachers" className="sticky top-20 z-30 bg-secondary shadow-card">
    <div className="container flex flex-col gap-2 py-3 sm:flex-row sm:justify-end sm:gap-3 md:py-4">
      <div className="relative sm:w-80 lg:w-96">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search teacher or subject…"
          aria-label="Search teachers"
          maxLength={60}
          className="h-11 w-full rounded-xl border border-border bg-card pl-11 pr-11 text-base text-foreground shadow-card outline-none transition-smooth placeholder:text-muted-foreground focus:border-accent focus:ring-2 focus:ring-accent/30 md:text-sm"
        />
        {search ? (
          <button
            type="button"
            onClick={() => onSearch("")}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <Select value={subject || ALL} onValueChange={(v) => onSubject(v === ALL ? "" : v)}>
        <SelectTrigger
          aria-label="Filter by subject"
          className="h-11 rounded-xl border-border bg-card px-4 text-base font-medium text-primary shadow-card focus:border-accent focus:ring-2 focus:ring-accent/30 focus:ring-offset-0 sm:w-60 md:text-sm"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-80 rounded-xl">
          <SelectItem value={ALL}>All subjects</SelectItem>
          {subjects.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  </div>
);

const Faculty = () => {
  const { data: people = [], isLoading, isError } = useQuery({
    queryKey: PUBLIC_FACULTY_KEY,
    queryFn: fetchPublicFaculty,
    refetchOnMount: "always",
  });
  const leadership = people.filter((p) => p.group === "leadership");
  const council = people.filter((p) => p.group === "council");
  const principal = leadership.find(isPrincipal);
  const subjects = groupBySubject(people);
  /** Subjects with a single teacher share one row. */
  const groupSubjects = subjects.filter((s) => s.teachers.length > 1);
  const singleSubjects = subjects.filter((s) => s.teachers.length === 1);

  const [subject, setSubject] = useState("");
  const [search, setSearch] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const filtering = Boolean(subject || search.trim());
  const found = filtering ? findTeachers(people, subject, search) : [];

  /** When the visitor has scrolled down the list, go back to its start so the results are in view. */
  const showStart = () => {
    const list = listRef.current;
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView();
  };
  const changeSubject = (next: string) => {
    setSubject(next);
    showStart();
  };
  const changeSearch = (next: string) => {
    setSearch(next);
    showStart();
  };
  const clear = () => {
    setSubject("");
    setSearch("");
  };

  return (
    <>
      <SEO
        title="Faculty & Team | The Concept Educational System"
        description="Meet the leadership and faculty behind The Concept Educational System: experienced educators committed to excellence at every level."
      />
      <PageHeader
        eyebrow="Our Faculty"
        title={<>Meet Our <span className="text-accent">Teachers</span> and Leadership</>}
        description="Experienced subject specialists and leading educationists, guiding students from Class 9 to entry tests."
      >
        {/* Keeps its height while loading, so the page does not jump. */}
        <div className={cn("mx-auto mt-10 grid max-w-xl grid-cols-3 divide-x divide-primary-foreground/15", !people.length && "invisible")}>
          {[
            [people.filter((p) => p.subjects.length).length, "Subject Teachers"],
            [subjects.length, "Subjects"],
            [council.length, "Council Mentors"],
          ].map(([n, l]) => (
            <div key={l} className="px-2">
              <div className="font-display text-3xl font-bold lining-nums text-accent md:text-4xl">{n}</div>
              <div className="mt-1 text-[11px] uppercase tracking-wider text-primary-foreground/70">{l}</div>
            </div>
          ))}
        </div>
      </PageHeader>

      <div ref={listRef} className="scroll-mt-20">
        <TeacherFilter subjects={subjects.map((s) => s.subject)} subject={subject} search={search} onSubject={changeSubject} onSearch={changeSearch} />
        {!people.length ? (
          <div className="container py-24 text-center text-muted-foreground">
            {isLoading ? (
              <>
                <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-accent" /> Loading teachers…
              </>
            ) : isError ? (
              "The teachers could not be loaded. Please try again in a moment."
            ) : (
              "Our teachers will appear here soon."
            )}
          </div>
        ) : filtering ? (
          <section className="container min-h-[60vh] py-10 md:py-14">
            <GroupTitle>{subject ? `Faculty of ${subject}` : "Search Results"}</GroupTitle>
            <p role="status" className="-mt-6 mb-8 text-center text-sm text-muted-foreground">
              {found.length === 1 ? "1 person found" : `${found.length} people found`}
            </p>
            {found.length ? (
              <Row>
                {found.map(({ person, line }) => (
                  <PersonCard key={person._id} person={person} line={line} />
                ))}
              </Row>
            ) : (
              <div className="text-center">
                <p className="mb-5 text-muted-foreground">No teacher matches your search.</p>
                <Button onClick={clear}>Show all teachers</Button>
              </div>
            )}
          </section>
        ) : (
          <>
            {principal ? (
              <section className="pt-10 md:pt-14">
                <div className="container max-w-5xl">
                  <div className="grid items-center gap-8 rounded-3xl border border-border bg-card p-6 shadow-card sm:p-10 md:grid-cols-[300px_1fr] md:gap-12">
                    <Portrait
                      person={principal}
                      line={principal.role}
                      className="mx-auto aspect-square w-full max-w-[300px] rounded-2xl shadow-elegant"
                    />
                    <div className="text-center md:text-left">
                      <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-[0.25em] text-accent">
                        Message from the Principal
                      </span>
                      <Quote className="mx-auto mb-3 h-8 w-8 text-accent/40 md:mx-0" aria-hidden />
                      <p className="text-lg leading-relaxed text-muted-foreground">
                        At The Concept Academy, we aim to inspire every student to Read, Rise, and Radiate. With a focus on strong concepts, discipline, and excellence, we prepare learners to succeed in both academics and life.
                      </p>
                      <div className="mt-6 border-t border-border pt-5">
                        <h2 className="font-display text-xl font-bold text-primary">{principal.name}</h2>
                        <p className="text-sm text-muted-foreground">{principal.role} · The Concept Academy</p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            ) : null}

            <div className="py-10 md:py-14 space-y-12">
              {leadership.length ? (
                <section className="container">
                  <GroupTitle>Leadership</GroupTitle>
                  <Row>
                    {leadership.map((m) => (
                      <PersonCard key={m._id} person={m} line={m.role} />
                    ))}
                  </Row>
                </section>
              ) : null}

              {council.length ? (
                <section className="container">
                  <div className="mx-auto mb-10 max-w-2xl text-center">
                    <h2 className="font-display text-3xl md:text-4xl font-bold text-primary">Mentors &amp; Academic Council</h2>
                    <p className="mt-4 text-lg text-balance text-muted-foreground">
                      Our council comprises leading educationists: curriculum developers, assessment experts, and authors affiliated with FBISE, NBF and the National Curriculum Council.
                    </p>
                  </div>
                  <Row>
                    {council.map((m) => (
                      <PersonCard key={m._id} person={m} line={m.role} />
                    ))}
                  </Row>
                </section>
              ) : null}

              {groupSubjects.map((s) => (
                <section key={s.subject} className="container">
                  <GroupTitle>Faculty of {s.subject}</GroupTitle>
                  <Row>
                    {s.teachers.map((t) => (
                      <PersonCard key={t._id} person={t} line={s.subject} />
                    ))}
                  </Row>
                </section>
              ))}

              {singleSubjects.length ? (
                <div className="container flex flex-wrap justify-center gap-12 lg:gap-x-6">
                  {singleSubjects.map((s) => (
                    <section key={s.subject} className="w-full lg:w-[calc((100%-3rem)/3)]">
                      <h2 className="mb-10 text-center font-display text-3xl font-bold text-primary lg:whitespace-nowrap lg:text-2xl xl:text-3xl">
                        {s.subject}
                      </h2>
                      <Row>
                        <PersonCard person={s.teachers[0]} line={s.subject} />
                      </Row>
                    </section>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>

      <section className="bg-secondary py-10 md:py-14">
        <div className="container">
          <SectionHeading
            eyebrow="Faculty Excellence"
            title="Experienced teachers. Proven methods."
            description="Our faculty combines subject expertise, modern teaching and personal care to help every student succeed."
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {excellence.map((e) => (
              <article key={e.title} className="rounded-2xl border border-border bg-card p-7 shadow-card transition-smooth hover:-translate-y-1 hover:shadow-elegant">
                <div className="mb-5 grid h-12 w-12 place-items-center rounded-xl bg-gold-gradient shadow-gold">
                  <e.icon className="h-6 w-6 text-accent-foreground" />
                </div>
                <h3 className="mb-2 font-display text-xl font-bold text-primary">{e.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{e.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-10 md:py-14">
        <div className="container">
          <div className="rounded-3xl bg-hero-gradient p-8 text-center text-primary-foreground shadow-elegant md:p-14">
            <h2 className="mb-4 font-display text-3xl font-bold text-balance md:text-4xl">Learn from teachers who care.</h2>
            <p className="mx-auto mb-8 max-w-xl text-primary-foreground/80">
              Apply for admission, or contact us with any question about our classes and teachers.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <Button asChild variant="hero" size="lg">
                <Link to="/admissions">Apply Now <ArrowRight className="h-4 w-4" /></Link>
              </Button>
              <Button asChild variant="outline-light" size="lg">
                <Link to="/contact">Contact Us</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export default Faculty;
