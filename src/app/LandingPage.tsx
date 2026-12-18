import Link from "next/link";
import { Space_Grotesk } from "next/font/google";
import { ArrowDown, ArrowUpRight, Check } from "lucide-react";
import Logo from "@/components/Logo";
import InstallAppButton from "@/components/InstallAppButton";

const display = Space_Grotesk({ subsets: ["latin"], weight: ["700"] });

const PILLARS = [
  {
    title: "Track It All.",
    body: "Check off official sets card by card and printing by printing, with market prices on what you own and what's left to get.",
    tag: "Official sets and Master Sets",
  },
  {
    title: "Design Your Pages.",
    body: "Drag cards into 4, 9, 12 or 16 pocket layouts, spread artwork across pockets the Michi way, and see it before you sleeve it.",
    tag: "Binder planner",
  },
  {
    title: "Find Your People.",
    body: "Mark cards for trade, message other collectors, share page designs and keep up with local events.",
    tag: "Community first",
  },
];

const DETAILS = [
  ["Master Sets For Anything", "Every Piplup, every Water type, or every card by one artist."],
  ["Printable Placeholders", "Card-sized stand-ins for exactly what's missing from a set."],
  ["What You Paid, What It's Worth", "Cost, market value and gain or loss on your dashboard."],
  ["Graded Cards Too", "Record the grade and value of slabbed cards alongside raw ones."],
];

const PLANS = [
  {
    name: "Free",
    price: "$0",
    note: "No Card Needed",
    items: ["Collection and Official Set Tracking", "1 Master Set", "1 Binder", "Community and Trading"],
  },
  {
    name: "Unlimited",
    price: "$4.99",
    note: "Per Month, Or $49.99 A Year",
    items: ["Everything Is Free", "Unlimited Master Sets", "Unlimited Binders", "Unlimited Binder Placeholders"],
    highlight: true,
  },
];

const shell = "max-w-6xl w-full mx-auto px-5 sm:px-8";
const primary =
  "inline-flex items-center justify-between gap-6 bg-magenta text-white text-sm font-bold rounded-md px-6 py-3.5 hover:brightness-110";
const secondary =
  "inline-flex items-center justify-between gap-6 border border-border text-ink text-sm font-bold rounded-md px-6 py-3.5 hover:bg-panel-2";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.2em] text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-magenta" />
      {children}
    </p>
  );
}

function Heading({ first, accent }: { first: string; accent: string }) {
  return (
    <h2 className={`${display.className} text-4xl sm:text-5xl uppercase tracking-tight leading-[0.95] text-ink`}>
      {first}
      <span className="block text-magenta">{accent}</span>
    </h2>
  );
}

// A sample binder page: the BinderBuddy card across four pockets, a few drawn
// cards and one still wanted.
function SampleBinder() {
  const pocket = "rounded-lg aspect-[5/7] border border-border bg-panel-2";
  return (
    <div aria-hidden className="relative w-full max-w-sm mx-auto lg:mr-0">
      <div className="absolute -inset-10 rounded-full bg-magenta opacity-15 blur-3xl" />
      <div className="relative grid grid-cols-3 gap-2.5 bg-panel border border-border rounded-2xl p-4 shadow-2xl lg:rotate-2">
        <div className="col-span-2 row-span-2 relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/binder-card.webp" alt="" className="absolute inset-0 h-full w-full object-contain" />
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={pocket}>
            <div className={`m-2 h-2/5 rounded ${i % 2 ? "bg-magenta" : "bg-teal"} opacity-70`} />
            <div className="mx-2 h-1.5 rounded bg-border" />
            <div className="mx-2 mt-1.5 h-1.5 w-1/2 rounded bg-border" />
          </div>
        ))}
        <div className="rounded-lg aspect-[5/7] border border-dashed border-border" />
      </div>
      <p className="relative mt-5 flex items-center justify-end gap-3 text-[10px] uppercase tracking-[0.2em] text-ink">
        <span className={`${display.className} text-2xl text-magenta`}>01</span>
        <span className="leading-relaxed">
          Your next page
          <br />
          starts here
        </span>
      </p>
    </div>
  );
}

export default function LandingPage() {
  return (
    // Clip, not hidden: it stops the hero glow causing sideways scroll without
    // breaking the sticky header.
    <div data-landing className="flex flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className={`${shell} flex items-center justify-between gap-4 py-3`}>
          <a href="#home" aria-label="BinderBuddy home">
            <Logo size={52} />
          </a>
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-8 text-sm text-muted">
            <a href="#experience" className="hover:text-ink">
              The Experience
            </a>
            <a href="#features" className="hover:text-ink">
              Features
            </a>
            <a href="#pricing" className="hover:text-ink">
              Pricing
            </a>
          </nav>
          <div className="flex items-center gap-4">
            <Link href="/login" className="text-sm font-semibold text-muted hover:text-ink">
              Log In
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 border border-border rounded-md px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-ink hover:border-magenta"
            >
              Sign Up <ArrowUpRight size={14} className="text-magenta" />
            </Link>
          </div>
        </div>
      </header>

      <section id="home" className={`${shell} grid lg:grid-cols-2 gap-14 items-center py-16 sm:py-24`}>
        <div className="flex flex-col gap-7">
          <Eyebrow>Pokémon collecting, organized</Eyebrow>
          <h1 className={`${display.className} text-5xl sm:text-7xl uppercase tracking-tight leading-[0.92] text-ink`}>
            Your Cards.
            <span className="block text-magenta">Your Way.</span>
          </h1>
          <p className="text-muted text-lg leading-relaxed max-w-md">
            Track what you own, see what&apos;s still missing, and design your dream binder before you touch a sleeve.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup" className={primary}>
              Get Started Free <ArrowUpRight size={16} />
            </Link>
            <a href="#experience" className={secondary}>
              Explore BinderBuddy <ArrowDown size={16} />
            </a>
            <InstallAppButton className={secondary} />
          </div>
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            <li>Free to start</li>
            <li className="text-magenta">•</li>
            <li>Built for collectors</li>
            <li className="text-magenta">•</li>
            <li>Made for community</li>
          </ul>
        </div>
        <SampleBinder />
      </section>

      <div className="h-1.5 brand-gradient" />

      <section id="experience" className={`${shell} scroll-mt-20 py-20 sm:py-28 flex flex-col gap-12`}>
        <div className="grid lg:grid-cols-2 gap-8 items-end">
          <div className="flex flex-col gap-5">
            <Eyebrow>01 / The experience</Eyebrow>
            <Heading first="Come for the checklist." accent="Stay for the binder." />
          </div>
          <p className="text-muted leading-relaxed max-w-md">
            Whether you&apos;re finishing your first set or chasing every printing of a favorite Pokémon, BinderBuddy
            keeps the list straight so you can enjoy the collecting.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-3">
          {PILLARS.map((p, i) => (
            <article
              key={p.title}
              className="flex flex-col gap-5 bg-panel border border-border rounded-lg p-7 hover:border-magenta transition-colors"
            >
              <span className="text-[11px] font-bold text-muted">0{i + 1}</span>
              <h3 className={`${display.className} text-2xl text-ink`}>{p.title}</h3>
              <p className="text-sm text-muted leading-relaxed flex-1">{p.body}</p>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{p.tag}</span>
            </article>
          ))}
        </div>
      </section>

      <section id="features" className="scroll-mt-20 border-y border-border bg-panel">
        <div className={`${shell} grid lg:grid-cols-2 gap-12 py-20 sm:py-28`}>
          <div className="flex flex-col gap-5">
            <Eyebrow>02 / The details</Eyebrow>
            <Heading first="Know what you have." accent="And what's next." />
          </div>
          <dl className="flex flex-col divide-y divide-border">
            {DETAILS.map(([title, body]) => (
              <div key={title} className="flex flex-col gap-1.5 py-5 first:pt-0 last:pb-0">
                <dt className={`${display.className} text-lg text-ink`}>{title}</dt>
                <dd className="text-sm text-muted">{body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section id="pricing" className={`${shell} scroll-mt-20 py-20 sm:py-28 flex flex-col gap-12`}>
        <div className="flex flex-col gap-5">
          <Eyebrow>03 / Pricing</Eyebrow>
          <Heading first="Start free." accent="Go unlimited." />
        </div>
        <div className="grid md:grid-cols-2 gap-3 max-w-3xl">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col gap-6 bg-panel border rounded-lg p-8 ${
                plan.highlight ? "border-magenta" : "border-border"
              }`}
            >
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-[0.2em] text-muted">{plan.name}</h3>
                <div className={`${display.className} text-5xl text-ink mt-3`}>{plan.price}</div>
                <div className="text-xs text-muted mt-1">{plan.note}</div>
              </div>
              <ul className="flex flex-col gap-3 flex-1">
                {plan.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink">
                    <Check size={15} className="text-magenta mt-0.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
              {/* Unlimited goes on to the monthly or yearly choice after signup. */}
              <Link
                href={plan.highlight ? "/signup?plan=unlimited" : "/signup"}
                className={plan.highlight ? primary : secondary}
              >
                {plan.highlight ? "Get Unlimited" : "Create Free Account"} <ArrowUpRight size={16} />
              </Link>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted max-w-3xl">
          Also sold one at a time: auto-filled Master Sets from $2.99 (each adds a binder) and Master Set placeholder PDFs from
          $2.00. Both are free for Unlimited members.
        </p>
      </section>

      <section className="border-t border-border bg-panel">
        <div className={`${shell} flex flex-col lg:flex-row lg:items-end justify-between gap-8 py-20`}>
          <div className="flex flex-col gap-5">
            <Eyebrow>04 / Your move</Eyebrow>
            <Heading first="Fill the" accent="empty pockets." />
          </div>
          <div className="flex flex-col items-start gap-4">
            <Link href="/signup" className={primary}>
              Get Started Free <ArrowUpRight size={16} />
            </Link>
            <p className="text-sm text-muted">
              Already Have An Account?{" "}
              <Link href="/login" className="text-ink font-semibold underline">
                Log In
              </Link>
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className={`${shell} flex flex-col sm:flex-row items-center justify-between gap-4 py-8 text-xs text-muted`}>
          <Logo size={40} />
          <p className="max-w-xl text-center sm:text-right">
            BinderBuddy is a fan-made app. It isn&apos;t affiliated with or endorsed by Nintendo, The Pokémon Company,
            Creatures Inc. or GAME FREAK.
          </p>
        </div>
      </footer>
    </div>
  );
}
