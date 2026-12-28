import { Fragment } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, Atom, BookMarked, BookOpen, BookOpenCheck, Calculator, Dna, Feather, FlaskConical, Globe, GraduationCap, Landmark,
  Languages, Monitor, MoonStar, ScrollText, Sigma, TrendingUp,
} from "lucide-react";
import SEO from "@/components/SEO";
import PageHeader from "@/components/PageHeader";
import SectionHeading from "@/components/SectionHeading";
import ProgramCard from "@/components/ProgramCard";
import { Button } from "@/components/ui/button";
import { institutions } from "@/data/institutions";

const groups = [
  {
    label: "Board Classes",
    title: "Matric and Intermediate",
    description: "SLO-aligned coaching and exam preparation for SSC and HSSC, with a strong focus on concepts and board exam readiness.",
    items: [
      { icon: BookOpen, title: "Pre-9", description: "Early support that prepares students for the start of their board classes.", level: "Foundation" },
      { icon: BookMarked, title: "Class 9", description: "Clear concepts, regular class tests and full-length papers on the FBISE pattern.", level: "SSC" },
      { icon: ScrollText, title: "Class 10", description: "Complete syllabus coverage, revision and practice for the final SSC exams.", level: "SSC" },
      { icon: GraduationCap, title: "Class 11", description: "Strong conceptual teaching in science, mathematics and computer science subjects.", level: "HSSC" },
      { icon: GraduationCap, title: "Class 12", description: "Board exam preparation that also builds the base for entry tests.", level: "HSSC" },
    ],
  },
  {
    label: "Entry Tests",
    title: "Entry-Test Preparation",
    description: "Focused concept revision, timed practice and problem-solving strategies for medical and engineering students.",
    items: [
      { icon: FlaskConical, title: "MDCAT", description: "Targeted, high-yield preparation for aspiring medical students.", level: "Medical" },
      { icon: Calculator, title: "ECAT", description: "Targeted preparation for aspiring engineering students.", level: "Engineering" },
      { icon: Globe, title: "Other Entry Tests", description: "Preparation for NUST-NET, ETEA, GRE and SAT.", level: "Test Prep" },
    ],
  },
  {
    label: "Special Programs",
    title: "Extra Support for Better Results",
    description: "Programs that find weak areas early and prepare students for the real exam.",
    items: [
      { icon: BookOpenCheck, title: "Crash Program", description: "Rapid revision of the whole syllabus with chapterwise daily tests and full-length model papers.", level: "Revision" },
      { icon: TrendingUp, title: "FBISE Position Plan", description: "Monthly tests, a Grand Mock Series and detailed performance analysis for students aiming for top positions.", level: "Toppers" },
      { icon: Sigma, title: "Math Assessment Test", description: "Regular concept-based tests and remedial sessions that strengthen mathematical skills.", level: "MAT" },
    ],
  },
];

const coreSubjects = [
  { icon: Atom, name: "Physics" },
  { icon: Calculator, name: "Mathematics" },
  { icon: FlaskConical, name: "Chemistry" },
  { icon: Dna, name: "Biology" },
  { icon: Monitor, name: "Computer Science" },
  { icon: Languages, name: "English" },
  { icon: Feather, name: "Urdu" },
  { icon: MoonStar, name: "Islamiat" },
  { icon: Landmark, name: "Pakistan Studies" },
];

const planned = institutions.filter((i) => i.comingSoon);

const Programs = () => (
  <>
    <SEO
      title="Programs & Courses | The Concept Academy"
      description="Coaching for Classes 9 to 12 (SSC and HSSC), MDCAT and ECAT preparation, crash programs and test series at The Concept Academy, Islamabad."
    />
    <PageHeader
      eyebrow="Programs"
      title={<>Strong Concepts. <span className="text-accent">Better Results.</span></>}
      description="Coaching for Classes 9 to 12 and entry-test preparation at The Concept Academy, Islamabad."
    />

    <div className="py-10 md:py-14 space-y-14 md:space-y-20">
      {groups.map((g, gi) => (
        <Fragment key={g.label}>
          <section className="container">
            <SectionHeading eyebrow={g.label} title={g.title} description={g.description} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {g.items.map((item, i) => (
                <ProgramCard key={item.title} {...item} index={i} />
              ))}
            </div>
          </section>
          {gi === 0 && (
            <section className="bg-secondary py-10 md:py-14">
              <div className="container">
                  <div className="mb-6 text-center md:mb-8">
                    <h3 className="font-display text-2xl font-bold text-primary md:text-3xl">Core Subjects</h3>
                    <p className="mt-2 text-sm text-muted-foreground md:text-base">Taught by subject specialists for SSC and HSSC.</p>
                  </div>
                  <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
                    {coreSubjects.map(({ icon: Icon, name }) => (
                      <li
                        key={name}
                        className="group flex flex-col items-center gap-2.5 rounded-2xl bg-card px-2 py-4 text-center shadow-card transition-smooth hover:-translate-y-0.5 hover:shadow-elegant md:flex-row md:gap-4 md:px-5 md:text-left"
                      >
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition-smooth group-hover:bg-gold-gradient group-hover:text-accent-foreground">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="text-xs font-semibold leading-snug text-primary sm:text-sm md:text-base">{name}</span>
                      </li>
                    ))}
                  </ul>
              </div>
            </section>
          )}
        </Fragment>
      ))}

      <section className="container">
        <SectionHeading eyebrow="Coming Soon" title="The next steps in our vision." />
        <div className="mx-auto grid max-w-4xl gap-6 sm:grid-cols-2">
          {planned.map((i) => (
            <Link
              key={i.slug}
              to={`/institutions/${i.slug}`}
              className="rounded-2xl border border-dashed border-accent/60 bg-secondary p-7 transition-smooth hover:border-accent"
            >
              <h3 className="font-display text-xl font-semibold text-primary">{i.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{i.comingSoon}</p>
            </Link>
          ))}
        </div>
      </section>

      <div className="container text-center">
        <Button asChild variant="hero" size="lg">
          <Link to="/admissions">Apply for Admission <ArrowRight className="h-4 w-4" /></Link>
        </Button>
      </div>
    </div>
  </>
);

export default Programs;
