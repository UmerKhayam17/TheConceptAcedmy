import { Link } from "react-router-dom";
import { ArrowRight, BookOpenCheck, HeartHandshake, Lightbulb, Presentation, Quote, Target, Users } from "lucide-react";
import SEO from "@/components/SEO";
import PageHeader from "@/components/PageHeader";
import SectionHeading from "@/components/SectionHeading";
import { Button } from "@/components/ui/button";
import { council, leadership, photoUrl, subjects, type Person } from "@/data/faculty";

/** Subjects with a single teacher share one row. */
const groupSubjects = subjects.filter((s) => s.teachers.length > 1);
const singleSubjects = subjects.filter((s) => s.teachers.length === 1);

const subjectId = (subject: string) => subject.toLowerCase().replace(/[^a-z]+/g, "-");

/** From the brochure's "Faculty Excellence", "Student-Centered Growth" and "Progressive Teaching" lists. */
const excellence = [
  { icon: BookOpenCheck, title: "Subject Specialists", text: "Highly experienced specialists teach their own subject, building strong concepts for board exams and entry tests." },
  { icon: Target, title: "Focused on Results", text: "Goal-oriented academic planning, regular tests and detailed performance analysis help every student improve." },
  { icon: Lightbulb, title: "Modern Teaching Methods", text: "Trained in modern pedagogy, our teachers use visual aids, animations, simulations and AI tools to make concepts clear." },
  { icon: Users, title: "Individual Attention", text: "Limited class strength allows teachers to give each student personal mentorship and guidance." },
  { icon: HeartHandshake, title: "Supportive Environment", text: "Approachable teachers and a safe, disciplined and positive atmosphere where students can learn with confidence." },
  { icon: Presentation, title: "Continuous Development", text: "Regular faculty development workshops and training programs keep our teaching standards high." },
];

const principal = leadership.find((m) => m.photo === "syed-waseem-hassan-shah")!;

const teacherCount = new Set(subjects.flatMap((s) => s.teachers.map((t) => t.photo))).size;

const PersonCard = ({ person, line }: { person: Person; line: string }) => (
  <article className="group w-[calc(50%-0.375rem)] sm:w-72 overflow-hidden rounded-2xl border border-border bg-card text-center shadow-card hover:shadow-elegant hover:-translate-y-1 transition-smooth">
    <div className="aspect-square overflow-hidden bg-secondary">
      <img
        src={photoUrl(person)}
        alt={`${person.name}, ${line}`}
        loading="lazy"
        width={640}
        height={640}
        className="h-full w-full object-cover transition-smooth duration-500 group-hover:scale-105"
      />
    </div>
    <div className="px-3 py-4 sm:px-4 sm:py-5">
      <h3 className="font-display text-base sm:text-lg font-semibold leading-snug text-primary">{person.name}</h3>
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

const Faculty = () => (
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
      <div className="mx-auto mt-10 grid max-w-xl grid-cols-3 divide-x divide-primary-foreground/15">
        {[
          [teacherCount, "Subject Teachers"],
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

    <nav aria-label="Jump to a subject" className="border-b border-border bg-secondary">
      <div className="container py-8 text-center">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-accent">Find teachers by subject</p>
        <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
          {subjects.map((s) => (
            <a
              key={s.subject}
              href={`#${subjectId(s.subject)}`}
              className="rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-primary shadow-card transition-smooth hover:border-primary hover:bg-primary hover:text-primary-foreground"
            >
              {s.subject}
            </a>
          ))}
        </div>
      </div>
    </nav>

    <section className="pt-20 md:pt-28">
      <div className="container max-w-5xl">
        <div className="grid items-center gap-8 rounded-3xl border border-border bg-card p-6 shadow-card sm:p-10 md:grid-cols-[300px_1fr] md:gap-12">
          <img
            src={photoUrl(principal)}
            alt={`${principal.name}, ${principal.role}`}
            width={640}
            height={640}
            className="mx-auto aspect-square w-full max-w-[300px] rounded-2xl object-cover shadow-elegant"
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

    <div className="py-20 md:py-28 space-y-20">
      <section className="container">
        <GroupTitle>Leadership</GroupTitle>
        <Row>
          {leadership.map((m) => (
            <PersonCard key={m.photo} person={m} line={m.role} />
          ))}
        </Row>
      </section>

      <section className="container">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold text-primary">Mentors &amp; Academic Council</h2>
          <p className="mt-4 text-lg text-balance text-muted-foreground">
            Our council comprises leading educationists: curriculum developers, assessment experts, and authors affiliated with FBISE, NBF and the National Curriculum Council.
          </p>
        </div>
        <Row>
          {council.map((m) => (
            <PersonCard key={m.photo} person={m} line={m.role} />
          ))}
        </Row>
      </section>

      {groupSubjects.map((s) => (
        <section key={s.subject} id={subjectId(s.subject)} className="container scroll-mt-32">
          <GroupTitle>Faculty of {s.subject}</GroupTitle>
          <Row>
            {s.teachers.map((t) => (
              <PersonCard key={t.photo} person={t} line={s.subject} />
            ))}
          </Row>
        </section>
      ))}

      <div className="container grid gap-20 lg:grid-cols-3 lg:gap-6">
        {singleSubjects.map((s) => (
          <section key={s.subject} id={subjectId(s.subject)} className="scroll-mt-32">
            <h2 className="mb-10 text-center font-display text-3xl font-bold text-primary lg:whitespace-nowrap lg:text-2xl xl:text-3xl">
              {s.subject}
            </h2>
            <Row>
              <PersonCard person={s.teachers[0]} line={s.subject} />
            </Row>
          </section>
        ))}
      </div>
    </div>

    <section className="bg-secondary py-20 md:py-28">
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

    <section className="pt-20 md:pt-28">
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

export default Faculty;
