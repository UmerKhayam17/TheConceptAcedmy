import { Link } from "react-router-dom";
import { Mail, Phone, Clock, MapPin, Facebook, Instagram, Youtube } from "lucide-react";
import logo from "@/assets/logo.png";
import { FACEBOOK_URL, INSTAGRAM_URL, YOUTUBE_URL } from "@/lib/socialLinks";
import { ACADEMY_ADDRESS, ACADEMY_TIMING, MAP_LINK_URL } from "@/lib/academyContact";

const socialLinks = [
  { label: "Facebook", href: FACEBOOK_URL, icon: Facebook },
  { label: "Instagram", href: INSTAGRAM_URL, icon: Instagram },
  { label: "YouTube", href: YOUTUBE_URL, icon: Youtube },
];

const Footer = () => {
  return (
    <footer className="bg-primary text-primary-foreground">
      <div className="container py-12 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="mb-4 space-y-4">
            <img src={logo} alt="The Concept Academy logo" className="h-20 w-auto [clip-path:inset(3.5%_1.5%_5.5%_0.5%_round_13px)]" width={113} height={80} loading="lazy" />
            <div>
              <div className="font-display text-xl font-bold">The Concept Academy</div>
              <div className="text-[10px] tracking-[0.2em] uppercase text-accent">Read | Rise | Radiate</div>
            </div>
          </div>
          <p className="text-sm text-primary-foreground/75 leading-relaxed">
            Concept-based coaching for Classes 9 to 12, MDCAT and ECAT in Islamabad, since 2016.
          </p>
          <div className="flex gap-3 mt-6">
            {socialLinks.map(({ label, href, icon: Icon }) => (
              <a
                key={label}
                href={href || undefined}
                target="_blank"
                rel="noreferrer"
                title={label}
                aria-label={href ? `The Concept Academy on ${label} (opens in a new tab)` : label}
                className="h-9 w-9 grid place-items-center rounded-full bg-primary-foreground/10 hover:bg-accent hover:text-accent-foreground transition-smooth"
              >
                <Icon className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>

        <div>
          <h3 className="font-display text-lg font-semibold mb-4 text-accent">Quick Links</h3>
          <ul className="space-y-2 text-sm">
            {[
              ["Home", "/"],
              ["About Us", "/about"],
              ["Programs", "/programs"],
              ["Admissions", "/admissions"],
              ["Faculty", "/faculty"],
              ["Blog", "/blog"],
              ["Contact", "/contact"],
            ].map(([label, to]) => (
              <li key={to}>
                <Link to={to} className="text-primary-foreground/75 hover:text-accent transition-smooth">
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-lg font-semibold mb-4 text-accent">Institutions</h3>
          <ul className="space-y-2 text-sm">
            {[
              { label: "The Concept Academy", to: "/institutions/academy", soon: false },
              { label: "The Concept School", to: "/institutions/school", soon: true },
              { label: "The Concept College", to: "/institutions/college", soon: true },
            ].map(({ label, to, soon }) => (
              <li key={to}>
                <Link to={to} className="text-primary-foreground/75 hover:text-accent transition-smooth">
                  {label}
                </Link>
                {soon && <span className="ml-2 text-xs text-accent">Coming soon</span>}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-lg font-semibold mb-4 text-accent">Get in Touch</h3>
          <ul className="space-y-3 text-sm text-primary-foreground/80">
            <li className="flex gap-3">
              <Phone className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <div>
                <div>0300-1009989</div>
                <div>0306-1009989</div>
              </div>
            </li>
            <li className="flex gap-3">
              <Mail className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <a href="mailto:theconceptacademyislamabad@gmail.com" className="break-all hover:text-accent">
                theconceptacademyislamabad@gmail.com
              </a>
            </li>
            <li className="flex gap-3">
              <Clock className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <span>{ACADEMY_TIMING}</span>
            </li>
            <li className="flex gap-3">
              <MapPin className="h-4 w-4 text-accent shrink-0 mt-0.5" />
              <a href={MAP_LINK_URL} target="_blank" rel="noopener noreferrer" className="hover:text-accent">
                {ACADEMY_ADDRESS}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-primary-foreground/10">
        <div className="container py-5 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-primary-foreground/60">
          <p>© {new Date().getFullYear()} The Concept Academy. All rights reserved.</p>
          <p>Read | Rise | Radiate</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
