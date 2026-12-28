import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

interface InstitutionCardProps {
  title: string;
  tagline: string;
  description: string;
  image: string;
  to: string;
  index?: number;
  /** Planned, not open yet: shows a badge and does not open a page. */
  comingSoon?: boolean;
}

const InstitutionCard = ({ title, tagline, description, image, to, index = 0, comingSoon }: InstitutionCardProps) => {
  const className =
    "group relative overflow-hidden rounded-2xl shadow-card hover:shadow-elegant transition-smooth animate-fade-up";
  const style = { animationDelay: `${index * 100}ms` };
  const inner = (
    <>
      <div className="aspect-[4/5] overflow-hidden">
        <img
          src={image}
          alt={`${title} — ${tagline}`}
          loading="lazy"
          width={1024}
          height={768}
          className="w-full h-full object-cover group-hover:scale-110 transition-smooth duration-700"
        />
      </div>
      <div className="absolute inset-0 bg-overlay-gradient" />
      <div className="absolute inset-0 p-7 flex flex-col justify-end text-primary-foreground">
        <span className="text-xs uppercase tracking-[0.25em] text-accent mb-2">{tagline}</span>
        <h3 className="font-display text-3xl font-bold mb-3">{title}</h3>
        <p className="text-sm text-primary-foreground/85 mb-5 line-clamp-3">{description}</p>
        {!comingSoon && (
          <span className="inline-flex items-center gap-2 text-accent font-medium group-hover:gap-3 transition-smooth">
            Explore <ArrowRight className="h-4 w-4" />
          </span>
        )}
      </div>
      {comingSoon && (
        <span className="absolute right-5 top-5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground shadow-card">
          Coming soon
        </span>
      )}
    </>
  );

  return comingSoon ? (
    <div className={className} style={style}>{inner}</div>
  ) : (
    <Link to={to} className={className} style={style}>{inner}</Link>
  );
};

export default InstitutionCard;
