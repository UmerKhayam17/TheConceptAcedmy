/** Leadership, council and teachers, as listed in the academy brochure. Photos: src/assets/faculty/<photo>.webp */
const photos = import.meta.glob<string>("../assets/faculty/*.webp", { eager: true, import: "default" });

export type Person = { name: string; photo: string; note?: string };
export type TeamMember = Person & { role: string };

export const photoUrl = (p: Person) => photos[`../assets/faculty/${p.photo}.webp`];

export const leadership: TeamMember[] = [
  { name: "Mian Imran Khaliq", role: "Founder & CEO", photo: "mian-imran-khaliq" },
  { name: "Syed Waseem Hassan Shah", role: "Director / Principal", photo: "syed-waseem-hassan-shah" },
  { name: "Prof. Shaheen Shah", role: "Vice Principal", photo: "shaheen-shah" },
  { name: "Prof. Aftab Ahmed", role: "Director Academics", photo: "aftab-ahmed" },
  { name: "Prof. M. Ikram", role: "Director Coordination", photo: "muhammad-ikram" },
  { name: "Sajid Hussain", role: "Director Finance", photo: "sajid-hussain" },
];

export const council: TeamMember[] = [
  { name: "Prof. Ajaz Ahmed", role: "Mentor & Academic Council", photo: "ajaz-ahmed" },
  { name: "Prof. Dr. Kashif Ali", role: "Mentor & Academic Council", photo: "kashif-ali" },
  { name: "Prof. Saqib Nazir", role: "Mentor & Academic Council", photo: "saqib-nazir" },
];

export const subjects: { subject: string; teachers: Person[] }[] = [
  {
    subject: "Physics",
    teachers: [
      { name: "Mian Imran Khaliq", photo: "mian-imran-khaliq" },
      { name: "Muhammad Ikram", photo: "muhammad-ikram" },
      { name: "Fahad Atta", photo: "fahad-atta" },
    ],
  },
  {
    subject: "Biology",
    teachers: [
      { name: "Dr. Kashif Ali", photo: "kashif-ali" },
      { name: "Sajid Kazmi", photo: "sajid-kazmi" },
      { name: "Muneeb Ashraf", photo: "muneeb-ashraf" },
    ],
  },
  {
    subject: "English",
    teachers: [
      { name: "Saqib Nazir", photo: "saqib-nazir" },
      { name: "Zubaria Shokat", photo: "zubaria-shokat" },
      { name: "Prof. Abid Malik", photo: "abid-malik" },
      { name: "Zahid Farooq", photo: "zahid-farooq" },
    ],
  },
  {
    subject: "Chemistry",
    teachers: [
      { name: "Shaheen Shah", photo: "shaheen-shah" },
      { name: "Muhammad Bilal", photo: "muhammad-bilal" },
      { name: "Zahoor Ali", photo: "zahoor-ali" },
    ],
  },
  {
    subject: "Mathematics",
    teachers: [
      { name: "Aftab Ahmed", photo: "aftab-ahmed" },
      { name: "Ahmedullah", photo: "ahmedullah" },
      { name: "Shaheer Abbas", photo: "shaheer-abbas" },
    ],
  },
  {
    subject: "Computer Science",
    teachers: [
      { name: "Ihsanullah Khan", photo: "ihsanullah-khan" },
      { name: "Akhtar Ali", photo: "akhtar-ali" },
      { name: "Usama Rustam", photo: "usama-rustam" },
    ],
  },
  {
    subject: "Islamiat",
    teachers: [
      { name: "Roohul Amin", photo: "roohul-amin" },
      { name: "Ajmal Khan", photo: "ajmal-khan" },
      { name: "Zainab Aslam", photo: "zainab-aslam" },
    ],
  },
  {
    subject: "Urdu",
    teachers: [
      { name: "Tariq Naeem", photo: "tariq-naeem" },
      { name: "Yasir Iqbal", photo: "yasir-iqbal" },
      { name: "Zahoor Ahmed", photo: "zahoor-ahmed" },
    ],
  },
  {
    subject: "Pakistan Studies",
    teachers: [
      { name: "Chan Shahzad", photo: "chan-shahzad" },
    ],
  },
  {
    subject: "Economics & Statistics",
    teachers: [
      { name: "Asadullah Jan", photo: "asadullah-jan", note: "Gold Medalist" },
    ],
  },
  {
    subject: "Biotechnology",
    teachers: [
      { name: "Waqas Ali", photo: "waqas-ali" },
    ],
  },
];
