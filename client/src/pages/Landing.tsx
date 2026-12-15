import { useEffect } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageSquare,
  Receipt,
  School,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SUPPORT_EMAIL } from "@/lib/subscription";

/** Brand green from the logo */
const GREEN = "#178a06";

const FEATURES = [
  {
    icon: Users,
    title: "Every learner in one place",
    text: "No more paper registers or scattered spreadsheets. One record per learner, with class, stream, photo and date of birth, found in seconds.",
  },
  {
    icon: FileSpreadsheet,
    title: "Bring your students in fast",
    text: "Fill in our spreadsheet and upload the whole school /class at once. Any row with a problem is listed so you can fix it.",
  },
  {
    icon: ClipboardList,
    title: "Marks without the maths",
    text: "Teachers enter marks for tests and exams. Totals, grades, positions and comments are worked out for you.",
  },
  {
    icon: FileText,
    title: "Report cards in minutes",
    text: "Print report cards for a whole class at once, with your school's logo and motto. Marks are entered once, so nothing is copied by hand.",
  },
  {
    icon: Receipt,
    title: "Fees & receipts",
    text: "Set fee structures, issue invoices, record payments and hand parents a proper receipt.",
  },
  {
    icon: MessageSquare,
    title: "Messages to parents",
    text: "Email guardians straight from Atom. SMS and WhatsApp are on the way.",
  },
];

const TRUST = [
  { icon: ShieldCheck, text: "Staff see only what their role needs" },
  { icon: Smartphone, text: "Works on phone and computer" },
  { icon: Clock, text: "Set up in an afternoon" },
];

const FAQS = [
  {
    q: "How does the free trial work?",
    a: "Create an account and set up your school. Everything is available to try. No payment details are needed, and nothing is charged when the trial ends.",
  },
  {
    q: "Can we bring in the records we already have?",
    a: "Yes. Fill in our spreadsheet with your students and upload a whole class or the whole school at once. Any row with a problem is listed so you can fix it.",
  },
  {
    q: "What if we get stuck?",
    a: "Ask Atom answers how-to questions inside the app at any time. When you need a person, it opens a support ticket with your conversation attached.",
  },
];

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "#features" },
      { label: "Ask Atom", href: "#ask-atom" },
      { label: "FAQ", href: "#faq" },
    ],
  },
  {
    title: "Get started",
    links: [
      { label: "Create account", href: "/register" },
      { label: "Sign in", href: "/login" },
      { label: "Forgot password", href: "/forgot-password" },
      { label: "Talk to us", href: `mailto:${SUPPORT_EMAIL}` },
    ],
  },
];

const STEPS = [
  { icon: UserPlus, title: "Create your account", text: "Sign up with your email and verify it.", detail: "About 2 minutes" },
  { icon: School, title: "Set up your school", text: "Add your school's details, classes, streams and terms.", detail: "Term templates included" },
  { icon: Users, title: "Bring in your people", text: "Add students, guardians and staff, then start entering results.", detail: "Each role sees only their part" },
];

export default function Landing() {
  // Section links glide instead of jumping, and stop below the sticky header.
  // Only on this page; people who prefer reduced motion keep the instant jump.
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prev = { behavior: root.style.scrollBehavior, padding: root.style.scrollPaddingTop };
    if (!reduce) root.style.scrollBehavior = "smooth";
    root.style.scrollPaddingTop = "72px";
    return () => {
      root.style.scrollBehavior = prev.behavior;
      root.style.scrollPaddingTop = prev.padding;
    };
  }, []);

  return (
    <div className="min-h-screen bg-white text-slate-800 font-sans">
      {/* Nav */}
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <a href="#top" className="flex items-center">
            <img src="/atom-logo.png" alt="Atom School Management" className="h-12 w-auto" />
          </a>
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#ask-atom" className="hover:text-slate-900">Ask Atom</a>
            <a href="#faq" className="hover:text-slate-900">FAQ</a>
            <a href="#contact" className="hover:text-slate-900">Contact</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link href="/register">
              <Button size="sm" className="text-white hover:opacity-90" style={{ backgroundColor: GREEN }}>
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="top" className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-green-50 via-white to-white" />
        <div
          className="absolute inset-0 -z-10 opacity-40 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]"
          style={{ backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)", backgroundSize: "22px 22px" }}
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 md:grid-cols-2 md:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-white px-3 py-1 text-xs font-medium text-green-800">
              <Sparkles className="h-3.5 w-3.5" /> School management, with an AI Assistant built in
            </span>
            <h1 className="mt-6 font-display text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
              Less paperwork.<br />More time for learners.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              Student records, marks, report cards, fees and messages to parents, all in Atom. Your
              staff enter things once, and Atom does the adding up, the printing and the reminding.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register">
                <Button size="lg" className="text-white hover:opacity-90" style={{ backgroundColor: GREEN }}>
                  Start your free trial <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <a href="#features">
                <Button size="lg" variant="outline">See what it does</Button>
              </a>
            </div>
            <p className="mt-4 text-sm text-slate-500">Free to try. No payment needed to start.</p>
            <div className="mt-10 grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 text-sm text-slate-600 sm:grid-cols-3">
              {TRUST.map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" style={{ color: GREEN }} /> {text}
                </div>
              ))}
            </div>
          </div>

          {/* Product preview */}
          <div>
            <div className="relative">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-green-900/5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-400">Term 3 results</p>
                  <p className="font-display text-lg font-semibold text-slate-900">Senior Two · East</p>
                </div>
                <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800">Published</span>
              </div>
              <div className="mt-4 space-y-3">
                {[
                  ["Mathematics", 82],
                  ["English", 74],
                  ["Biology", 68],
                  ["History", 79],
                ].map(([subject, avg]) => (
                  <div key={subject as string}>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600">{subject}</span>
                      <span className="font-medium text-slate-900">{avg}% avg</span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100">
                      <div className="h-2 rounded-full" style={{ width: `${avg}%`, backgroundColor: GREEN }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-slate-50 p-4">
                <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Sparkles className="h-3.5 w-3.5" style={{ color: GREEN }} /> Ask Atom
                </p>
                <p className="mt-1 text-sm text-slate-700">"How do I print report cards for the whole class?"</p>
              </div>
            </div>
            <div className="absolute -bottom-6 -left-6 hidden items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-50">
                <FileText className="h-4 w-4" style={{ color: GREEN }} />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">42 report cards ready</p>
                <p className="text-xs text-slate-500">Senior Two · East, Term 3</p>
              </div>
            </div>
            </div>
            <p className="mt-10 text-center text-xs text-slate-400">Example data, for illustration</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-slate-100 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold text-slate-900">Everything a school office needs</h2>
            <p className="mt-3 text-slate-600">Built for how schools in Uganda work: terms, streams, guardians and mobile phones.</p>
          </div>
          {/* An open list, not boxed cards */}
          <div className="mx-auto mt-12 grid max-w-5xl gap-x-16 md:grid-cols-2">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-4 border-t border-slate-200 py-7">
                <Icon className="mt-1 h-6 w-6 shrink-0" style={{ color: GREEN }} />
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-900">{title}</h3>
                  <p className="mt-1.5 leading-relaxed text-slate-600">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Ask Atom */}
      <section id="ask-atom" className="bg-green-50 py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 md:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-2 text-sm font-medium text-green-800">
              <Sparkles className="h-4 w-4" /> Ask Atom
            </span>
            <h2 className="mt-3 font-display text-3xl font-bold text-slate-900">An AI Assistant that knows the system</h2>
            <p className="mt-4 leading-relaxed text-slate-600">
              Stuck on a step? Ask Atom in plain language and get a clear answer, right where you're working. If it can't
              help, it hands you over to our support team with the conversation attached.
            </p>
            <ul className="mt-6 space-y-3 text-slate-700">
              {["Answers how-to questions for every part of Atom", "Opens a support ticket when you need a person"].map((t) => (
                <li key={t} className="flex gap-3">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-green-700" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-green-100">
            <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-green-600 px-4 py-3 text-sm text-white">
              How do I add a new stream to Senior One?
            </div>
            <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm text-slate-700">
              Go to <strong>Classes</strong>, open <strong>Senior One</strong> and choose <strong>Add stream</strong>.
              Give it a name, like "West", and save. Students can then be moved into it from the Students page.
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold text-slate-900">Up and running in an afternoon</h2>
            <p className="mt-3 text-slate-600">No installation and no training days. Three steps and your school is on Atom.</p>
          </div>
          <div className="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {/* Dashed line joining the steps (desktop) */}
            <div className="absolute left-[16.67%] right-[16.67%] top-8 hidden border-t-2 border-dashed border-green-200 md:block" />
            {STEPS.map(({ icon: Icon, title, text, detail }, i) => (
              <div key={title} className="relative text-center">
                <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow-md ring-1 ring-slate-200">
                  <Icon className="h-7 w-7" style={{ color: GREEN }} />
                  <span
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white ring-4 ring-white"
                    style={{ backgroundColor: GREEN }}
                  >
                    {i + 1}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold text-slate-900">{title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-600">{text}</p>
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800">
                  <Check className="h-3.5 w-3.5" /> {detail}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link href="/register">
              <Button size="lg" className="text-white hover:opacity-90" style={{ backgroundColor: GREEN }}>
                Start your free trial <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-20">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center font-display text-3xl font-bold text-slate-900">Questions schools ask</h2>
          <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200">
            {FAQS.map((f) => (
              <details key={f.q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-slate-900">
                  {f.q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section id="contact" className="py-20 text-white" style={{ background: `linear-gradient(135deg, ${GREEN}, #0f5a04)` }}>
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="text-center">
            <BookOpen className="mx-auto h-10 w-10 opacity-90" />
            <h2 className="mt-4 font-display text-3xl font-bold text-white">Ready to bring your school onto Atom?</h2>
            <p className="mx-auto mt-3 max-w-xl text-green-50">
              Start a free trial today, or talk to us and we'll help you set up.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/register">
                <Button size="lg" className="bg-white text-green-900 hover:bg-green-50">
                  Start your free trial
                </Button>
              </Link>
              <Button asChild size="lg" variant="outline" className="border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white">
                <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Atom for our school")}`}>
                  <Mail className="mr-2 h-4 w-4" /> Talk to us
                </a>
              </Button>
            </div>
            {/* For visitors without an email app set up, where the mailto link does nothing */}
            <p className="mt-4 text-sm text-green-50">
              Or email us at{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-white underline underline-offset-2 select-all">
                {SUPPORT_EMAIL}
              </a>
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="inline-block rounded-xl bg-white px-3 py-2">
              <img src="/atom-logo.png" alt="Atom School Management" className="h-10 w-auto" />
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed">
              School management for Ugandan schools: students, results, report cards, fees and parent
              messages in one place, with Ask Atom to help along the way.
            </p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="mt-4 inline-flex items-center gap-2 text-sm text-slate-300 hover:text-white">
              <Mail className="h-4 w-4" /> {SUPPORT_EMAIL}
            </a>
          </div>
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-sm font-semibold text-white">{col.title}</p>
              <ul className="mt-4 space-y-3 text-sm">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.href.startsWith("#") || l.href.startsWith("mailto:") ? (
                      <a href={l.href} className="hover:text-white">{l.label}</a>
                    ) : (
                      <Link href={l.href} className="hover:text-white">{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs sm:px-6 md:flex-row">
            <p>© {new Date().getFullYear()} Atom School Management. All rights reserved.</p>
            <p>Made in Uganda, for Ugandan schools.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
