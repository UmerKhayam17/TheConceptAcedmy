import { Quote, Star } from "lucide-react";
import { isUrdu } from "@/lib/reviewApi";
import { publicPhotoUrl } from "@/lib/websitePhoto";

interface TestimonialCardProps {
  quote: string;
  name: string;
  role: string;
  photo?: string;
  /** Stars 1-5; none shown when empty. */
  rating?: number;
  index?: number;
}

const TestimonialCard = ({ quote, name, role, photo, rating, index = 0 }: TestimonialCardProps) => (
  <figure
    className="flex h-full w-full flex-col bg-card border border-border rounded-2xl p-8 shadow-card relative animate-fade-up"
    style={{ animationDelay: `${index * 100}ms` }}
  >
    <Quote className="h-10 w-10 text-accent/30 mb-3" />
    {isUrdu(quote) ? (
      <blockquote dir="rtl" lang="ur" className="mb-6 break-words text-lg leading-[2.2] text-foreground/85" style={{ fontFamily: "'Noto Nastaliq Urdu', serif" }}>
        {quote}
      </blockquote>
    ) : (
      <blockquote className="text-foreground/85 leading-relaxed mb-6 italic break-words">"{quote}"</blockquote>
    )}
    <figcaption className="mt-auto flex items-center gap-4">
      {photo ? (
        <img src={publicPhotoUrl(photo)} alt={name} loading="lazy" className="h-16 w-16 shrink-0 rounded-full object-cover object-top ring-2 ring-accent" />
      ) : null}
      <div className="min-w-0">
        <div className="break-words font-display text-lg font-semibold text-primary">{name}</div>
        <div className="text-sm text-muted-foreground">{role}</div>
        {rating ? (
          <div className="mt-1 flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
            {Array.from({ length: rating }, (_, i) => (
              <Star key={i} className="h-4 w-4 fill-accent text-accent" />
            ))}
          </div>
        ) : null}
      </div>
    </figcaption>
  </figure>
);

export default TestimonialCard;
