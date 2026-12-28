/** Results and reviews as printed in the academy brochure. */
export type Achiever = { name: string; marks: string };

export const boardAchievers: { className: string; students: Achiever[] }[] = [
  {
    className: "Class 12",
    students: [
      { name: "Maryum Gaffar", marks: "97%" },
      { name: "Muhammad Anas", marks: "96%" },
      { name: "Hafsa", marks: "95%" },
      { name: "M. Taha Rana", marks: "95%" },
      { name: "Kaleem Ullah", marks: "95%" },
    ],
  },
  {
    className: "Class 11",
    students: [
      { name: "Dilawar Abbas", marks: "93%" },
      { name: "Sayeda Rubab", marks: "92%" },
      { name: "Rida Saqib", marks: "92%" },
      { name: "Huda Sehar", marks: "92%" },
      { name: "Hooria Ajmal", marks: "90%" },
    ],
  },
  {
    className: "Class 10",
    students: [
      { name: "Fatima Gaffar", marks: "98%" },
      { name: "Azka Ahmed", marks: "96%" },
      { name: "Miskaat Sayed", marks: "95%" },
      { name: "Ali Hassan", marks: "95%" },
      { name: "Mehreen Wazir", marks: "94%" },
    ],
  },
  {
    className: "Class 9",
    students: [
      { name: "Hira Haneef", marks: "97%" },
      { name: "Haider Ali", marks: "97%" },
      { name: "Amna Sehar", marks: "96%" },
      { name: "Sayed Abdullah Shah", marks: "96%" },
      { name: "Afnan Shaheen", marks: "94%" },
    ],
  },
];

export const mdcatAchievers = [
  "Muhammad Ahmad",
  "Ayesha Khalid",
  "Laiba Fayaz",
  "Ayesha Rafi",
  "Maria Khalil",
  "Mohib Ullah Khan",
  "Eman Ahmed",
  "Abdul Mateen",
  "Hifza Rahim",
  "Muhammad Mahad",
];

export type Review = { name: string; quote: string; urdu?: boolean };

export const parentReviews: Review[] = [
  {
    name: "Iftkhar Ahmed",
    quote: "The academy studies are going great, I'm really happy that my child is studying well and their performance is improving!",
  },
  {
    name: "Dr. Mulazim Hussain",
    quote:
      "Concept is very good academy for students. Its good teaching environment, hard working teachers and good results of students makes it a choice academy for students of Matric and intermediate levels. I'll highly recommend it for kids needing help for their preparations for exit exams.",
  },
  {
    name: "Prof. Gaffar Shaheen",
    quote: "کانسیپٹ اکیڈمی ایک معیاری ادارہ ہے۔ یہاں تجربہ کار اساتذہ جدید طریقۂ تدریس کے ذریعے طلبا کی کامیابی کی جانب رہنمائی کرتے ہیں۔",
    urdu: true,
  },
];
