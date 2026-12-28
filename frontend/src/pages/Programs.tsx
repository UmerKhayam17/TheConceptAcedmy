import { Link } from "react-router-dom";
import {
  ArrowRight, BookMarked, BookOpen, BookOpenCheck, Calculator, FlaskConical, Globe, GraduationCap, ScrollText, Sigma, TrendingUp,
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
  "Physics", "Mathematics", "Chemistry", "Biology", "Computer Science", "English", "Urdu", "Islamiat", "Pakistan Studies",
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

    <div className="py-20 md:py-28 space-y-20">
      {groups.map((g, gi) => (
        <section key={g.label} className="container">
          <SectionHeading eyebrow={g.label} title={g.title} description={g.description} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {g.items.map((item, i) => (
              <ProgramCard key={item.title} {...item} index={i} />
            ))}
          </div>
          {gi === 0 && (
            <div className="mt-10 text-center">
              <p className="mb-4 text-sm font-semibold text-primary">Core subjects</p>
              <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
                {coreSubjects.map((s) => (
                  <span key={s} className="rounded-full border border-border bg-secondary px-4 py-1.5 text-sm text-primary">{s}</span>
                ))}
              </div>
            </div>
          )}
        </section>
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
