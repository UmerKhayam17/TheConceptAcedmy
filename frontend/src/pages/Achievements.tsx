import { Crown, Medal, Star, Trophy } from "lucide-react";
import SEO from "@/components/SEO";
import PageHeader from "@/components/PageHeader";
import SectionHeading from "@/components/SectionHeading";
import TestimonialCard from "@/components/TestimonialCard";
import { boardAchievers, mdcatAchievers, parentReviews } from "@/data/achievers";

const stats = [
  { icon: Crown, value: "2nd", label: "Position, FBISE SSC 2023-24" },
  { icon: Trophy, value: "98%", label: "Top Class 10 Result" },
  { icon: Star, value: "97%", label: "Top Class 12 Result" },
  { icon: Medal, value: "97%", label: "Top Class 9 Result" },
];

const TITLES = /^(M\.|Muhammad|Sayed|Sayeda)\s+(?=\S)/;
/** First letters of the name, e.g. "Hira Haneef" → "HH". */
const initials = (name: string) => {
  const words = name.split(" ");
  return (words.length > 2 ? name.replace(TITLES, "").split(" ") : words).slice(0, 2).map((w) => w[0]).join("");
};

const AchieverCard = ({ name, marks }: { name: string; marks?: string }) => (
  <article className="w-[calc(50%-0.5rem)] rounded-2xl border border-border bg-card p-5 text-center shadow-card transition-smooth hover:-translate-y-1 hover:shadow-elegant sm:w-48">
    <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-gold-gradient font-display text-xl font-bold text-accent-foreground shadow-card">
      {initials(name)}
    </div>
    <h3 className="font-display text-base font-semibold leading-snug text-primary">{name}</h3>
    {marks ? <div className="mt-2 font-display text-2xl font-bold lining-nums text-accent">{marks}</div> : null}
  </article>
);

const Achievements = () => (
  <>
    <SEO
      title="High Achievers | The Concept Academy"
      description="Board results and MDCAT success stories of The Concept Academy, Islamabad, with reviews from parents."
    />
    <PageHeader
      eyebrow="High Achievers"
      title={<>Success <span className="text-accent">Speaks!</span></>}
      description="Our student Maryam Ghaffar secured 2nd Position in the FBISE SSC Exams 2023-24. Meet more of the students who made us proud."
    />

    <section className="bg-secondary py-16 md:py-20">
      <div className="container grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl bg-card p-5 text-center shadow-card sm:p-7">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-gold-gradient shadow-gold">
              <s.icon className="h-6 w-6 text-accent-foreground" />
            </div>
            <div className="font-display text-3xl font-bold lining-nums text-primary md:text-4xl">{s.value}</div>
            <div className="mt-1 text-sm text-muted-foreground">{s.label}</div>
          </div>
        ))}
      </div>
    </section>

    <section className="py-20 md:py-28">
      <div className="container">
        <SectionHeading eyebrow="Board Results" title="High Achievers by Class" />
        <div className="space-y-14">
          {boardAchievers.map((group) => (
            <div key={group.className}>
              <h3 className="mb-6 text-center font-display text-2xl font-bold lining-nums text-primary">{group.className}</h3>
              <div className="flex flex-wrap justify-center gap-4">
                {group.students.map((s) => (
                  <AchieverCard key={s.name} {...s} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="bg-secondary py-20 md:py-28">
      <div className="container">
        <SectionHeading eyebrow="Entry Tests" title="MDCAT Success Stories" />
        <div className="mx-auto flex max-w-6xl flex-wrap justify-center gap-4">
          {mdcatAchievers.map((name) => (
            <AchieverCard key={name} name={name} />
          ))}
        </div>
      </div>
    </section>

    <section className="py-20 md:py-28">
      <div className="container">
        <SectionHeading eyebrow="Parents Speak" title="What parents say about The Concept Academy." />
        <div className="grid gap-6 md:grid-cols-3">
          {parentReviews.map((r, i) => (
            <TestimonialCard key={r.name} {...r} role="Parent" index={i} />
          ))}
        </div>
      </div>
    </section>
  </>
);

export default Achievements;
