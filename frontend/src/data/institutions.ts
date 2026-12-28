import schoolImg from "@/assets/school.jpg";
import collegeImg from "@/assets/college.jpg";
import academyImg from "@/assets/academy.jpg";
import { ACADEMY_TIMING } from "@/lib/academyContact";

export type Institution = {
  slug: string;
  title: string;
  tagline: string;
  shortDescription: string;
  overview: string;
  programs: string[];
  facilities: string[];
  /** Empty: the page asks visitors to contact the academy. */
  timings: { label: string; hours: string }[];
  image: string;
  /** Set while the institution is planned but not open yet: its Home page card shows "Coming soon" with this text. */
  comingSoon?: string;
};

export const institutions: Institution[] = [
  {
    slug: "school",
    title: "The Concept School",
    tagline: "Foundation Years · Pre-Nursery to Matric",
    shortDescription:
      "A nurturing environment where curiosity is sparked, character is shaped, and lifelong learning begins.",
    overview:
      "The Concept School builds strong academic foundations from the very first years. Our integrated curriculum balances the national syllabus with critical thinking, creativity, and moral development — preparing every child for a confident future.",
    programs: [
      "Pre-Nursery to KG",
      "Primary (Class 1 – 5)",
      "Middle (Class 6 – 8)",
      "Matric — Science & Computer (9 – 10)",
    ],
    facilities: [
      "Spacious, air-conditioned classrooms",
      "Science, computer & language labs",
      "Dedicated junior play & activity zones",
      "Daily transport on safe, monitored routes",
      "Qualified, vetted teaching faculty",
    ],
    timings: [
      { label: "Classes", hours: "Monday – Friday · 8:00 AM – 2:00 PM" },
      { label: "Office", hours: "Monday – Saturday · 8:00 AM – 5:00 PM" },
    ],
    image: schoolImg,
    comingSoon: "Part of our future vision: a school that builds strong foundations.",
  },
  {
    slug: "college",
    title: "The Concept College",
    tagline: "Intermediate · FSc, ICS, I.Com & FA",
    shortDescription:
      "Where intermediate students transform into board toppers and university-ready scholars.",
    overview:
      "The Concept College delivers a rigorous intermediate program with a sharp focus on Federal Board excellence and entry-test readiness. Small batches, expert subject specialists, and continuous assessment create a culture of consistent achievement.",
    programs: [
      "FSc Pre-Medical",
      "FSc Pre-Engineering",
      "ICS (Physics · Maths · Computer)",
      "I.Com & FA Humanities",
    ],
    facilities: [
      "Well-equipped Physics, Chemistry & Biology labs",
      "Digital classrooms with smart boards",
      "Library with research-grade reference material",
      "Dedicated entry-test (MDCAT/ECAT) coaching",
      "Career counselling & university guidance",
    ],
    timings: [
      { label: "Morning Session", hours: "Monday – Saturday · 8:00 AM – 2:00 PM" },
      { label: "Evening Session", hours: "Monday – Saturday · 4:00 PM – 7:00 PM" },
    ],
    image: collegeImg,
    comingSoon: "Part of our future vision: a college that prepares future generations.",
  },
  {
    slug: "academy",
    title: "The Concept Academy",
    tagline: "Coaching · Classes 9 to 12, MDCAT & ECAT",
    shortDescription:
      "Concept-based coaching for Classes 9 to 12, MDCAT and ECAT.",
    overview:
      "The Concept Academy is an academic coaching center in Islamabad, established in 2016 and dedicated to concept-based, result-oriented learning. We help students move beyond rote memorization and build deep conceptual clarity, problem-solving skills and genuine academic confidence.",
    programs: [
      "Classes 9 and 10 (SSC)",
      "Classes 11 and 12 (HSSC)",
      "MDCAT Preparation",
      "ECAT Preparation",
      "Crash Program: revision and test series",
    ],
    facilities: [
      "Well-lit, ventilated and air-conditioned classrooms",
      "Visual aids and interactive tools in classrooms",
      "Safe, disciplined, clean and organized campus",
      "Regular class tests and full-length papers",
      "AI attendance, visible to parents online",
      "Results on the web portal and app",
    ],
    timings: [{ label: "Classes", hours: ACADEMY_TIMING }],
    image: academyImg,
  },
];

export const getInstitution = (slug: string) =>
  institutions.find((i) => i.slug === slug);
