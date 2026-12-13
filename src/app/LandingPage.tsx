import Link from "next/link";
import { BookOpen, Check, FileDown, LayoutGrid, MessagesSquare, Palette, TrendingUp, Wallet } from "lucide-react";
import Logo from "@/components/Logo";

const FEATURES = [
  {
    icon: LayoutGrid,
    title: "Track official sets",
    body: "Check off what you own, card by card and printing by printing, from the classics to the newest releases.",
  },
  {
    icon: Wallet,
    title: "Build Master Sets",
    body: "A checklist for anything you collect: every Piplup, every Water type, every card by one artist.",
  },
  {
    icon: TrendingUp,
    title: "Know what it's worth",
    body: "See market prices on your cards, what you paid, and what it would cost to finish a set.",
  },
  {
    icon: BookOpen,
    title: "Plan your binder",
    body: "Drag cards into 4, 9, 12 or 16 pocket pages before you sleeve them. Cards you still need show faded.",
  },
  {
    icon: Palette,
    title: "Michi method layouts",
    body: "Spread artwork across pockets, share your page designs and copy ones you like.",
  },
  {
    icon: FileDown,
    title: "Printable placeholders",
    body: "Print card-sized stand-ins for exactly what's missing, ready to slot into empty pockets.",
  },
  {
    icon: MessagesSquare,
    title: "Trade and connect",
    body: "Mark cards for trade, message other collectors and find events on the community calendar.",
  },
];

const PLANS = [
  {
    name: "Free",
    price: "$0",
    note: "No card needed",
    items: ["Track your collection and official sets", "1 Master Set", "1 binder", "Community and trading"],
  },
  {
    name: "Unlimited",
    price: "$4.99/mo",
    note: "or $49.99 a year",
    items: ["Everything in Free", "Unlimited Master Sets", "Unlimited binders", "Print your Michi artwork"],
    highlight: true,
  },
];

// A sample binder page drawn in CSS: artwork across four pockets, with a few
// cards owned and one still wanted.
function SamplePage() {
  const pocket = "rounded-md aspect-[5/7] border";
  return (
    <div aria-hidden className="grid grid-cols-3 gap-2 w-full max-w-64 bg-panel border border-border rounded-2xl p-3">
      <div className="col-span-2 row-span-2 rounded-md brand-gradient flex items-center justify-center">
        <Palette size={28} className="text-[#0b0c14]" />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className={`${pocket} border-border bg-panel-2`}>
          <div className="m-1.5 h-2/5 rounded-sm bg-teal opacity-60" />
          <div className="mx-1.5 h-1 rounded bg-border" />
        </div>
      ))}
      <div className={`${pocket} border-dashed border-border`} />
    </div>
  );
}

function SignUpLink({ children }: { children: React.ReactNode }) {
  return (
    <Link href="/signup" className="brand-gradient text-[#0b0c14] font-bold rounded-lg px-6 py-3 text-center">
      {children}
    </Link>
  );
}

export default function LandingPage() {
  return (
    <div className="flex flex-col gap-16 pb-8">
      <section className="flex flex-col items-center text-center gap-5 pt-6">
        <Logo size={120} />
        <div className="flex flex-col gap-3 max-w-xl">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
            Your collection, organized like your dream binder
          </h1>
          <p className="text-muted text-base">
            Track the Pokémon cards you own, see what&apos;s still missing, and design your binder pages before you
            touch a sleeve.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs sm:max-w-none sm:justify-center">
          <SignUpLink>Get started free</SignUpLink>
          <Link
            href="/login"
            className="border border-border text-ink font-semibold rounded-lg px-6 py-3 text-center hover:bg-panel-2"
          >
            Log in
          </Link>
        </div>
        <SamplePage />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink text-center">Everything for the way you collect</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex flex-col gap-2 bg-panel border border-border rounded-2xl p-5 last:sm:col-span-2">
              <div className="flex items-center gap-2">
                <Icon size={18} className="text-teal" />
                <h3 className="font-semibold text-ink text-sm">{title}</h3>
              </div>
              <p className="text-muted text-sm">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink text-center">Start free, upgrade when you need to</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col gap-3 bg-panel border rounded-2xl p-5 ${
                plan.highlight ? "border-teal" : "border-border"
              }`}
            >
              <div>
                <h3 className="font-semibold text-ink text-sm">{plan.name}</h3>
                <div className="text-2xl font-extrabold text-ink mt-1">{plan.price}</div>
                <div className="text-xs text-muted">{plan.note}</div>
              </div>
              <ul className="flex flex-col gap-1.5">
                {plan.items.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-muted">
                    <Check size={14} className="text-good mt-1 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted text-center">
          Also sold one at a time: auto-filled Master Sets from $2.99 (each adds a binder) and placeholder PDFs from
          $2.00.
        </p>
      </section>

      <section className="flex flex-col items-center text-center gap-4 bg-panel border border-border rounded-2xl p-8">
        <h2 className="text-xl font-bold text-ink">Ready to fill those pockets?</h2>
        <p className="text-muted text-sm max-w-sm">Create a free account and start checking off your collection.</p>
        <SignUpLink>Get started free</SignUpLink>
        <p className="text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="text-teal font-medium">
            Log in
          </Link>
        </p>
      </section>

      <footer className="text-center text-xs text-muted">
        BinderBuddy is a fan-made app. It isn&apos;t affiliated with or endorsed by Nintendo, The Pokémon Company,
        Creatures Inc. or GAME FREAK.
      </footer>
    </div>
  );
}
