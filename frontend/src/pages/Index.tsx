import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  GraduationCap, Users, Trophy, BookOpen, Sparkles, Calculator, FlaskConical, ShieldCheck,
  HeartHandshake, ArrowRight, Award, ClipboardCheck, Compass, MonitorCheck, PartyPopper, Timer, Volleyball,
} from "lucide-react";
import SEO from "@/components/SEO";
import HeroSlider from "@/components/HeroSlider";
import SectionHeading from "@/components/SectionHeading";
import InstitutionCard from "@/components/InstitutionCard";
import ProgramCard from "@/components/ProgramCard";
import TestimonialCard from "@/components/TestimonialCard";
import BlogCard from "@/components/BlogCard";
import SwipeRow from "@/components/SwipeRow";
import { Button } from "@/components/ui/button";
import { parentReviews } from "@/data/achievers";
import { institutions } from "@/data/institutions";
import { blogs, toBlogItem } from "@/data/highlights";
import { fetchPublicBlogs } from "@/lib/blogApi";

const whyUs = [
  { icon: BookOpen, title: "Concept-Based Learning", description: "We build clear understanding first, then practise it with class tests and full-length papers." },
  { icon: Users, title: "Experienced Teachers", description: "Subject specialists who are supportive, approachable and committed to student success." },
  { icon: HeartHandshake, title: "Personal Attention", description: "Limited class strength, with mentorship and guidance for each student." },
  { icon: MonitorCheck, title: "Parents Stay Informed", description: "Attendance and results are shared online, with regular parent and teacher meetings." },
  { icon: ShieldCheck, title: "Safe Environment", description: "A safe, disciplined campus with clean, well-lit and air-conditioned classrooms." },
  { icon: Trophy, title: "Recognised Results", description: "2nd Position in the FBISE SSC Exams 2023-24, and Class 10 results up to 98%." },
];

/** The open institution first, then the planned ones. */
const homeInstitutions = [...institutions].sort((a, b) => Number(!!a.comingSoon) - Number(!!b.comingSoon));

const programs = [
  { icon: BookOpen, title: "Classes 9 and 10", description: "SSC coaching with regular tests on the FBISE pattern.", level: "SSC" },
  { icon: GraduationCap, title: "Classes 11 and 12", description: "HSSC coaching that builds concepts for board exams and entry tests.", level: "HSSC" },
  { icon: FlaskConical, title: "MDCAT Preparation", description: "Preparation for the medical college entry test.", level: "Entry Test" },
  { icon: Calculator, title: "ECAT Preparation", description: "Preparation for the engineering college entry test.", level: "Entry Test" },
  { icon: Timer, title: "Crash Program", description: "Rapid revision with daily chapter tests and full-length model papers.", level: "Revision" },
  { icon: Trophy, title: "FBISE Position Plan", description: "Monthly tests, a Grand Mock Series and remedial classes for top board results.", level: "Board Exams" },
];

const academyLife = [
  { icon: Compass, title: "Workshops and Career Guidance", description: "Career counselling, subject workshops and study-skills training." },
  { icon: Award, title: "Annual Award Distribution", description: "A yearly ceremony to honour outstanding students and dedicated teachers." },
  { icon: Volleyball, title: "Sports and Trips", description: "Inter-class sports events and occasional recreational trips." },
  { icon: Sparkles, title: "Parent Engagement", description: "Result sharing, attendance updates and academic review meetings." },
  { icon: ClipboardCheck, title: "Math Assessment Test", description: "Regular concept-based tests and remedial sessions to strengthen Math skills." },
  { icon: PartyPopper, title: "Pre-Exam Farewell", description: "A special event with exam strategies and last-minute tips before the FBISE exams." },
];

const Index = () => {
  const blogQ = useQuery({
    queryKey: ["public-blogs", 1, 6],
    queryFn: () => fetchPublicBlogs(1, 6),
    refetchOnMount: "always", // new posts show at once
  });
  const posts = blogQ.data?.posts ?? [];
  const blogCards = posts.length ? posts.map(toBlogItem) : blogQ.isLoading ? [] : blogs;

  return (
    <>
      <SEO
        title="The Concept Academy"
        description="The Concept Academy: concept-based coaching for Classes 9 to 12, MDCAT and ECAT in Islamabad."
      />
      <HeroSlider />

      {/* About overview */}
      <section className="py-20 md:py-28">
        <div className="container grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
          <div>
            <span className="inline-block text-xs uppercase tracking-[0.25em] text-accent font-semibold mb-3">
              About The Concept
            </span>
            <h2 className="font-display text-3xl md:text-5xl font-bold text-primary mb-6 text-balance">
              <span className="block">One vision.</span>
              <span className="block text-accent">A strong foundation.</span>
              <span className="block">A future of possibilities.</span>
            </h2>
            <p className="text-muted-foreground text-lg leading-relaxed mb-5">
              The Concept Educational System is an evolving educational vision rooted in the belief that quality education builds strong foundations for a successful future.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-5">
              Our journey began in 2016 with The Concept Academy in Islamabad, dedicated to conceptual learning, academic excellence and student development.
            </p>
            <p className="text-muted-foreground leading-relaxed mb-8">
              With a vision to expand into school and college education, we aspire to build an integrated educational system that develops knowledge, character, creativity and lifelong learning.
            </p>
            <Button asChild variant="default" size="lg">
              <Link to="/about">Read Our Story <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-5">
            {[
              { value: "2016", label: "Our Beginning", text: "Established in Islamabad" },
              { value: "01", label: "Founding Institution", text: "The Concept Academy" },
              { value: "School", label: "Future Vision", text: "Building Strong Foundations", future: true },
              { value: "College", label: "Future Vision", text: "Preparing Future Generations", future: true },
            ].map((c, i) => (
              <div key={c.value} className="bg-card border border-border rounded-2xl p-5 sm:p-7 shadow-card hover:shadow-elegant hover:-translate-y-1 transition-smooth animate-fade-up" style={{ animationDelay: `${i * 80}ms` }}>
                <div className={`font-display text-3xl md:text-4xl font-bold lining-nums ${c.future ? "text-accent" : "text-primary"}`}>{c.value}</div>
                <div className="text-sm font-semibold text-foreground mt-2">{c.label}</div>
                <div className="text-sm text-muted-foreground mt-0.5">{c.text}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Institutions */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="container">
          <SectionHeading
            eyebrow="Our Institutions"
            title="One academy today. A wider vision ahead."
            description="Our journey began with The Concept Academy in 2016. A school and a college are the next steps in our vision."
          />
          <div className="grid md:grid-cols-3 gap-7">
            {homeInstitutions.map((inst, i) => (
              <InstitutionCard
                key={inst.slug}
                title={inst.title}
                tagline={inst.comingSoon ? "Future Vision" : inst.tagline.split("·")[0].trim()}
                description={inst.comingSoon ?? inst.shortDescription}
                comingSoon={!!inst.comingSoon}
                image={inst.image}
                to={`/institutions/${inst.slug}`}
                index={i}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-20 md:py-28">
        <div className="container">
          <SectionHeading
            eyebrow="Why Choose Us"
            title="An education built on substance, not slogans."
            description="Six reasons families across Islamabad have trusted The Concept since 2016."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {whyUs.map((w, i) => (
              <ProgramCard key={w.title} {...w} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* Programs Highlight */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="container">
          <SectionHeading
            eyebrow="Programs"
            title="From Class 9 to entry tests."
            description="Board classes, entry test preparation and special programs at The Concept Academy."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {programs.map((p, i) => (
              <ProgramCard key={p.title} {...p} index={i} />
            ))}
          </div>
          <div className="text-center mt-12">
            <Button asChild variant="default" size="lg">
              <Link to="/programs">View All Programs <ArrowRight className="h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Life at the academy */}
      <section className="py-20 md:py-28">
        <div className="container">
          <SectionHeading
            eyebrow="Academy Life"
            title="More than classrooms."
            description="Events and activities that build confidence, teamwork and a love of learning."
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {academyLife.map((a, i) => (
              <ProgramCard key={a.title} {...a} index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-20 md:py-28 bg-secondary">
        <div className="container">
          <SectionHeading
            eyebrow="Voices of The Concept"
            title="What parents say."
          />
          <div className="grid md:grid-cols-3 gap-6">
            {parentReviews.map((r, i) => (
              <TestimonialCard key={r.name} {...r} role="Parent" index={i} />
            ))}
          </div>
        </div>
      </section>

      {/* Blog / Insights — slider */}
      <section className="py-20 md:py-28">
        <div className="container">
          <SectionHeading
            eyebrow="From the Concept Journal"
            title="Insights, guides & student stories."
            description="Practical advice from our mentors and admissions team, written to help students and parents make better decisions."
          />
          <SwipeRow ariaLabel="Latest blog posts">
            {blogCards.map((b) => <BlogCard key={b.to ?? b.title} post={b} />)}
          </SwipeRow>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 md:py-28">
        <div className="container">
          <div className="relative overflow-hidden rounded-3xl bg-hero-gradient text-primary-foreground p-10 md:p-16 shadow-elegant">
            <div className="absolute -top-20 -right-20 h-72 w-72 rounded-full bg-accent/30 blur-3xl" />
            <div className="absolute -bottom-20 -left-20 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
            <div className="relative max-w-3xl">
              <span className="text-xs uppercase tracking-[0.25em] text-accent font-semibold">Admissions Open</span>
              <h2 className="font-display text-3xl md:text-5xl font-bold mt-3 mb-5 text-balance">
                Begin your child's journey at The Concept today.
              </h2>
              <p className="text-primary-foreground/80 text-lg mb-8 max-w-2xl">
                The Concept Academy is open for Classes 9 to 12, MDCAT and ECAT. Class strength is limited so every student gets individual attention.
              </p>
              <div className="flex flex-wrap gap-4">
                <Button asChild variant="hero" size="lg">
                  <Link to="/admissions">Apply Now <ArrowRight className="h-4 w-4" /></Link>
                </Button>
                <Button asChild variant="outline-light" size="lg">
                  <Link to="/contact">Talk to Admissions</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export default Index;
