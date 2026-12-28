import blogMdcat from "@/assets/blog-mdcat.jpg";
import blogStudy from "@/assets/blog-studyhabits.jpg";
import blogMentor from "@/assets/blog-mentor.jpg";
import type { BlogItem } from "@/components/BlogCard";
import { formatBlogDate, publicBlogImage, type PublicBlogPost } from "@/lib/blogApi";

/** Website card for a published post; posts without a photo get a stock one. */
export const toBlogItem = (post: PublicBlogPost): BlogItem => ({
  image: post.coverImage ? publicBlogImage(post.slug, post.coverImage) : blogStudy,
  category: post.category,
  title: post.title,
  excerpt: post.excerpt,
  author: post.author || formatBlogDate(post.publishedAt),
  readTime: `${post.readMinutes} min read`,
  to: `/blog/${post.slug}`,
});

/** Sample cards, shown on the home page only until the first post is published. */
export const blogs: BlogItem[] = [
  {
    image: blogMdcat,
    category: "Exam Prep",
    title: "How to Crack MDCAT in Your First Attempt: A 12-Month Plan",
    excerpt:
      "A realistic month-by-month strategy from our top MDCAT mentors covering syllabus, mocks and stress control.",
    author: "Dr. Hassan Raza",
    readTime: "8 min read",
  },
  {
    image: blogStudy,
    category: "Study Skills",
    title: "Five Study Habits That Separate A-Graders from the Rest",
    excerpt:
      "Active recall, spaced repetition, deep work: the proven techniques our toppers use every single day.",
    author: "Ms. Samina Khan",
    readTime: "6 min read",
  },
  {
    image: blogMentor,
    category: "Parenting",
    title: "Why Personal Mentorship Outperforms Bigger Class Sizes",
    excerpt:
      "Research-backed insight into how one-to-one mentorship transforms outcomes from primary years onward.",
    author: "Mr. Imran Ali",
    readTime: "5 min read",
  },
  {
    image: blogMdcat,
    category: "Career",
    title: "Choosing Between Pre-Medical & Pre-Engineering: A Decision Guide",
    excerpt:
      "A clear framework to help students and parents make the right intermediate stream choice.",
    author: "Counselling Desk",
    readTime: "7 min read",
  },
];
