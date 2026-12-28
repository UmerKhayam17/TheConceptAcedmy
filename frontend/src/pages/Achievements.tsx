import { Crown, Loader2, Trophy } from "lucide-react";
import SEO from "@/components/SEO";
import PageHeader from "@/components/PageHeader";
import SectionHeading from "@/components/SectionHeading";
import ParentReviews from "@/components/ParentReviews";
import { usePublicAchievers } from "@/hooks/useAchievers";
import { ACHIEVER_CATEGORIES, type AchieverCategory, type PublicAchiever } from "@/lib/achieverApi";
import { cn } from "@/lib/utils";
import { publicPhotoUrl } from "@/lib/websitePhoto";

const BOARD_CLASSES: AchieverCategory[] = ["class12", "class11", "class10", "class9"];
const ENTRY_TESTS: AchieverCategory[] = ["mdcat", "ecat"];

const TITLES = /^(M\.|Muhammad|Sayed|Sayeda)\s+(?=\S)/;
/** First letters of the name, e.g. "Hira Haneef" → "HH". */
const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  return (words.length > 2 ? name.replace(TITLES, "").split(/\s+/) : words).slice(0, 2).map((w) => w[0]).join("");
};

/** Round photo with a gold ring, as in the brochure; initials when there is no photo. */
const Portrait = ({ student, className }: { student: PublicAchiever; className: string }) => (
  <div className={cn("mx-auto grid place-items-center overflow-hidden rounded-full border-4 border-accent bg-primary font-display text-2xl font-bold text-primary-foreground shadow-card", className)}>
    {student.photo ? (
      <img src={publicPhotoUrl(student.photo)} alt={student.name} loading="lazy" className="h-full w-full object-cover object-top" />
    ) : (
      initials(student.name)
    )}
  </div>
);

const AchieverCard = ({ student }: { student: PublicAchiever }) => (
  <article className="w-[calc(50%-0.5rem)] rounded-2xl border border-border bg-card p-5 text-center shadow-card transition-smooth hover:-translate-y-1 hover:shadow-elegant sm:w-48">
    <Portrait student={student} className="mb-4 h-28 w-28" />
    <h3 className="break-words font-display text-base font-semibold leading-snug text-primary">{student.name}</h3>
    {student.result ? (
      <div className="mt-2 inline-block max-w-full break-words rounded-lg bg-accent px-4 py-0.5 font-display text-xl font-bold lining-nums text-accent-foreground">
        {student.result}
      </div>
    ) : null}
    {student.note ? <div className="mt-1.5 break-words text-xs text-muted-foreground">{student.note}</div> : null}
  </article>
);

const CardRow = ({ students }: { students: PublicAchiever[] }) => (
  <div className="mx-auto flex max-w-6xl flex-wrap justify-center gap-4">
    {students.map((s) => (
      <AchieverCard key={s._id} student={s} />
    ))}
  </div>
);

const Achievements = () => {
  const { data = [], isLoading, isError } = usePublicAchievers();
  const inCategory = (c: AchieverCategory) => data.filter((s) => s.category === c);
  const positions = inCategory("position");
  const classes = BOARD_CLASSES.map((c) => ({ category: c, students: inCategory(c) })).filter((g) => g.students.length);
  const entryTests = ENTRY_TESTS.map((c) => ({ category: c, students: inCategory(c) })).filter((g) => g.students.length);
  const topResults = classes.filter((g) => g.students[0].result);

  return (
    <>
      <SEO
        title="High Achievers | The Concept Academy"
        description="Board results and entry test success stories of The Concept Academy, Islamabad, with reviews from parents."
      />
      <PageHeader
        eyebrow="High Achievers"
        title={<>Success <span className="text-accent">Speaks!</span></>}
        description="Meet the students of The Concept Academy who made us proud."
      />

      {isLoading ? (
        <div className="py-24 text-center text-muted-foreground">
          <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-accent" /> Loading achievers…
        </div>
      ) : !data.length ? (
        <p className="container py-24 text-center text-muted-foreground">
          {isError ? "The achievers could not be loaded. Please try again in a moment." : "Our achievers will appear here soon."}
        </p>
      ) : null}

      {positions.length || topResults.length ? (
        <section className="bg-secondary py-10 md:py-12">
          <div className="container space-y-6">
            {positions.length ? (
              <div className="flex flex-wrap justify-center gap-6">
                {positions.map((s) => (
                  <article key={s._id} className="w-full max-w-xl rounded-2xl bg-gold-gradient p-7 text-center text-accent-foreground shadow-gold">
                    {s.photo ? <Portrait student={s} className="mb-4 h-40 w-40 border-primary" /> : <Crown className="mx-auto mb-3 h-9 w-9" />}
                    {s.result ? <div className="font-display text-3xl font-bold lining-nums md:text-4xl">{s.result}</div> : null}
                    <h2 className="mt-2 break-words font-display text-xl font-semibold">{s.name}</h2>
                    {s.note ? <p className="mt-1 text-sm">{s.note}</p> : null}
                  </article>
                ))}
              </div>
            ) : null}
            {topResults.length ? (
              <div className="flex flex-wrap justify-center gap-4 sm:gap-6">
                {topResults.map((g) => (
                  <div
                    key={g.category}
                    className="w-[calc(50%-0.5rem)] rounded-2xl bg-card p-5 text-center shadow-card sm:p-7 lg:w-[calc((100%-4.5rem)/4)]"
                  >
                    <Trophy className="mx-auto mb-3 h-7 w-7 text-accent" />
                    <div className="break-words font-display text-3xl font-bold lining-nums text-primary md:text-4xl">{g.students[0].result}</div>
                    <div className="mt-1 text-sm text-muted-foreground">Top {ACHIEVER_CATEGORIES[g.category]} Result</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {classes.length ? (
        <section className="py-10 md:py-14">
          <div className="container">
            <SectionHeading eyebrow="Board Results" title="High Achievers by Class" />
            <div className="space-y-10">
              {classes.map((g) => (
                <div key={g.category}>
                  <h3 className="mb-6 text-center font-display text-2xl font-bold lining-nums text-primary">{ACHIEVER_CATEGORIES[g.category]}</h3>
                  <CardRow students={g.students} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {entryTests.map((g) => (
        <section key={g.category} className="bg-secondary py-10 md:py-14">
          <div className="container">
            <SectionHeading eyebrow="Entry Tests" title={`${ACHIEVER_CATEGORIES[g.category]} Success Stories`} />
            <CardRow students={g.students} />
          </div>
        </section>
      ))}

      <ParentReviews eyebrow="Parents Speak" title="What parents say about The Concept Academy." />
    </>
  );
};

export default Achievements;
