import { Target, Eye, Heart, BookOpenCheck, Users2, LineChart, ShieldCheck, GraduationCap, Sparkles } from "lucide-react";
import SEO from "@/components/SEO";
import PageHeader from "@/components/PageHeader";
import SectionHeading from "@/components/SectionHeading";
import ceo from "@/assets/ceo.jpg";

const whyUs = [
  {
    icon: BookOpenCheck,
    title: "Concept-Based Teaching",
    text: "Modern teaching techniques, a clear study plan with home revision tasks, and FBISE practical (PBA) preparation with experiments, animations and simulations.",
  },
  {
    icon: Users2,
    title: "Personal Attention",
    text: "Limited class strength, personal mentorship and goal-oriented academic planning for each student.",
  },
  {
    icon: LineChart,
    title: "Regular Tests and Results",
    text: "Class tests and full-length papers on the FBISE pattern, with results shared with parents on time through the web portal and app.",
  },
  {
    icon: ShieldCheck,
    title: "Safe, Disciplined Environment",
    text: "A clean and organized campus with well-lit, ventilated and air-conditioned classrooms, and a positive, focused atmosphere.",
  },
  {
    icon: GraduationCap,
    title: "Student Motivation",
    text: "Hard work is recognised through awards, certificates, distinctions and merit scholarships.",
  },
  {
    icon: Sparkles,
    title: "Experienced Academic Council",
    text: "Our council includes curriculum developers, assessment experts and authors affiliated with FBISE, NBF and the National Curriculum Council.",
  },
];

const About = () => (
  <>
    <SEO
      title="About Us | The Concept Educational System"
      description="Learn about The Concept Educational System: our story, vision, mission, and a personal message from Founder and CEO Mian Imran Khaliq."
    />
    <PageHeader
      eyebrow="About"
      title={<>One&nbsp;Vision. <span className="text-accent">Strong&nbsp;Foundations.</span> Brighter&nbsp;Futures.</>}
      description="The Concept Educational System is more than an educational initiative. It is a vision built on academic excellence, strong values and meaningful learning. Beginning with The Concept Academy in 2016, we aspire to create educational opportunities that empower learners, shape character and inspire generations."
    />

    {/* Intro */}
    <section className="py-20 md:py-28">
      <div className="container max-w-4xl">
        <SectionHeading
          eyebrow="Our Story"
          title="An institution built around the student."
        />
        <div className="space-y-6 text-lg text-muted-foreground leading-relaxed">
          <p>
            Our journey began in 2016 with The Concept Academy in Islamabad, dedicated to conceptual learning, academic excellence and student development.
          </p>
          <p>
            We understand that every child is a dream in the making. That's why we go beyond textbooks to build confidence, character and curiosity in every student. Parents choose us not just for our proven academic results, but for the care, mentorship and moral guidance we offer.
          </p>
          <p>
            With a vision to expand into school and college education, we aspire to build an integrated educational system that develops knowledge, character, creativity and lifelong learning.
          </p>
        </div>
      </div>
    </section>

    {/* Vision Mission Values */}
    <section className="py-20 md:py-28 bg-secondary">
      <div className="container">
        <SectionHeading eyebrow="What We Stand For" title="Vision, Mission & Values" />
        <div className="grid md:grid-cols-3 gap-6">
          {[
            {
              icon: Eye,
              title: "Our Vision",
              text: "To shape confident, curious and compassionate learners who are ready to succeed in academics and lead meaningful lives.",
            },
            {
              icon: Target,
              title: "Our Mission",
              text: "To provide quality, concept-based education that builds strong minds and good character through modern teaching, personal attention and a caring environment.",
            },
            {
              icon: Heart,
              title: "Our Values",
              text: "Integrity, mentorship, discipline, and a deep, personal commitment to every student's growth, academically and personally.",
            },
          ].map((v, i) => (
            <div
              key={v.title}
              className="bg-card rounded-2xl p-8 shadow-card hover:shadow-elegant transition-smooth animate-fade-up"
              style={{ animationDelay: `${i * 100}ms` }}
            >
              <div className="h-14 w-14 rounded-xl bg-gold-gradient grid place-items-center mb-5 shadow-gold">
                <v.icon className="h-6 w-6 text-accent-foreground" />
              </div>
              <h3 className="font-display text-2xl font-bold text-primary mb-3">{v.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{v.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* CEO Message */}
    <section className="py-20 md:py-28">
      <div className="container grid lg:grid-cols-5 gap-10 lg:gap-16 items-center">
        <div className="lg:col-span-2">
          <div className="relative">
            <div className="absolute -inset-4 bg-gold-gradient rounded-3xl rotate-3 opacity-20" />
            <img
              src={ceo}
              alt="Mian Imran Khaliq, Founder and CEO of The Concept Educational System"
              loading="lazy"
              width={1300}
              height={1516}
              className="relative rounded-3xl shadow-elegant w-full"
            />
          </div>
        </div>
        <div className="lg:col-span-3">
          <span className="inline-block text-xs uppercase tracking-[0.25em] text-accent font-semibold mb-3">
            Message from the Founder &amp; CEO
          </span>
          <h2 className="font-display text-3xl md:text-4xl font-bold text-primary mb-6 text-balance">
            "Every student is seen. Every potential is boosted. Every dream is taken seriously."
          </h2>
          <div className="space-y-4 text-muted-foreground leading-relaxed">
            <p>
              In 2016, I founded The Concept Academy not just as an institution, but as a mission. With over 20 years in education, national curriculum development and textbook authorship, I had seen firsthand what our students truly needed: not just better grades, but better guidance, better mentorship and a better system.
            </p>
            <p>
              Today, our academy stands out in Islamabad because we offer more than classrooms. We offer a complete academic ecosystem. Our council comprises leading educationists: curriculum developers, assessment experts, and authors affiliated with FBISE, NBF and the National Curriculum Council.
            </p>
            <p>
              Together, we shape young minds not only to succeed in exams, but to lead with confidence, clarity and character. At The Concept Academy, every student is seen. Every potential is boosted. Every dream is taken seriously. We don't just prepare students for board exams or entry tests. We prepare them for life.
            </p>
          </div>
          <div className="mt-7 pt-6 border-t border-border">
            <div className="font-display text-xl font-bold text-primary">Mian Imran Khaliq</div>
            <div className="text-sm text-muted-foreground">Founder &amp; CEO · The Concept Educational System</div>
          </div>
        </div>
      </div>
    </section>

    {/* Why Choose The Concept Academy */}
    <section className="py-20 md:py-28 bg-secondary">
      <div className="container">
        <SectionHeading
          eyebrow="The Concept Advantage"
          title="Why parents and students choose The Concept Academy."
          description="Six reasons families choose us, from teaching to student care."
        />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {whyUs.map((w, i) => (
            <article
              key={w.title}
              className="group relative bg-card rounded-2xl p-7 border border-border shadow-card hover:shadow-elegant hover:-translate-y-1 transition-smooth animate-fade-up overflow-hidden"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-gold-gradient opacity-10 group-hover:opacity-20 transition-smooth" />
              <div className="relative h-12 w-12 rounded-xl bg-primary/10 grid place-items-center mb-5 group-hover:bg-gold-gradient transition-smooth">
                <w.icon className="h-6 w-6 text-primary group-hover:text-accent-foreground transition-smooth" />
              </div>
              <h3 className="relative font-display text-xl font-bold text-primary mb-2">{w.title}</h3>
              <p className="relative text-muted-foreground leading-relaxed text-sm">{w.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  </>
);

export default About;
