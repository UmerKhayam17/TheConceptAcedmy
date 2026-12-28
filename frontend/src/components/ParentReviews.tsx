import { useQuery } from "@tanstack/react-query";
import SectionHeading from "@/components/SectionHeading";
import TestimonialCard from "@/components/TestimonialCard";
import { cn } from "@/lib/utils";
import { fetchPublicReviews, PUBLIC_REVIEWS_KEY } from "@/lib/reviewApi";

type Props = {
  eyebrow: string;
  title: string;
  /** Show only the newest ones. */
  limit?: number;
  className?: string;
};

/** Website section with the parent reviews added in the admin panel. Hidden while there are none. */
const ParentReviews = ({ eyebrow, title, limit, className }: Props) => {
  const { data = [] } = useQuery({ queryKey: PUBLIC_REVIEWS_KEY, queryFn: fetchPublicReviews, refetchOnMount: "always" });
  const reviews = data.slice(0, limit);
  if (!reviews.length) return null;

  return (
    <section className={cn("py-10 md:py-14", className)}>
      <div className="container">
        <SectionHeading eyebrow={eyebrow} title={title} />
        {/* auto-rows-fr: every card is as tall as the tallest one, in all rows. */}
        <div className="grid auto-rows-fr gap-6 md:grid-cols-3">
          {reviews.map((r, i) => (
            <TestimonialCard key={r._id} name={r.name} role={r.role} quote={r.quote} photo={r.photo} rating={r.rating} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default ParentReviews;
