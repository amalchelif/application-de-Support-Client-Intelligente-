import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import {
  ArrowRightIcon,
  BotIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  CircleDotIcon,
  GaugeCircleIcon,
  HeadphonesIcon,
  Layers3Icon,
  MessageSquareMoreIcon,
  PlugZapIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";

const heroHighlights = [
  "Omnichannel inbox for web + social",
  "AI answers grounded in your product data",
  "Escalate to human agents in one click",
  "Organization-safe roles and integrations",
];

const sections = [
  { label: "Product", href: "#product" },
  { label: "Workflow", href: "#workflow" },
  { label: "Channels", href: "#channels" },
  { label: "Results", href: "#results" },
];

const supportPillars = [
  {
    title: "Live Command Center",
    description:
      "Track every conversation from first contact to resolution with clear ownership and priority views.",
    icon: Layers3Icon,
  },
  {
    title: "Grounded AI Replies",
    description:
      "Generate fast answers from your knowledge base, documents, and product catalog so replies stay reliable.",
    icon: BotIcon,
  },
  {
    title: "Secure Operations",
    description:
      "Protect customer operations with organization-scoped access, backend-only secrets, and controlled plugins.",
    icon: ShieldCheckIcon,
  },
  {
    title: "Assist + Handoff",
    description:
      "Let AI solve common requests instantly, then route complex conversations to the right teammate with context.",
    icon: HeadphonesIcon,
  },
];

const supportSteps = [
  {
    title: "Connect your channels",
    description: "Link website chat and social providers so new messages land in one support flow.",
    icon: PlugZapIcon,
  },
  {
    title: "Train your support brain",
    description: "Upload docs, FAQs, and product sheets to build the knowledge base AI uses to answer.",
    icon: SparklesIcon,
  },
  {
    title: "Automate first response",
    description: "Respond quickly with grounded AI, route low-confidence cases, and preserve full conversation context.",
    icon: MessageSquareMoreIcon,
  },
  {
    title: "Measure and optimize",
    description: "Track resolution speed, escalations, and coverage to improve quality every week.",
    icon: GaugeCircleIcon,
  },
];

const channels = ["Website Widget", "Facebook", "Knowledge Base", "Dashboard Inbox", "Voice Plugin", "Webhook Events"];

const resultStats = [
  { label: "Faster first response", value: "< 20s" },
  { label: "Conversations centralized", value: "100%" },
  { label: "Agent context per thread", value: "Full" },
  { label: "Customer channels", value: "Multi" },
];

const testimonials = [
  {
    quote:
      "We replaced scattered inboxes with one support cockpit. Our team now resolves issues without jumping between tools.",
    author: "Operations Lead",
    company: "Retail Brand",
  },
  {
    quote:
      "The knowledge-grounded assistant gives our agents a strong first draft and keeps answers consistent across shifts.",
    author: "CX Manager",
    company: "SaaS Company",
  },
  {
    quote:
      "Escalations arrive with context attached, so specialists can solve difficult cases quickly instead of re-asking basics.",
    author: "Support Director",
    company: "Ecommerce Team",
  },
];

const faqs = [
  {
    question: "Can Federer support both AI and human agents?",
    answer:
      "Yes. AI handles common requests first, then routes conversations to human teammates when confidence is low or a user requests escalation.",
  },
  {
    question: "Does the assistant use our own data?",
    answer:
      "Yes. Responses are grounded on your uploaded files and catalog sources, so teams can deliver accurate and on-brand help.",
  },
  {
    question: "Is this ready for organization-level security?",
    answer:
      "Yes. The platform is built around organization scoping, protected routes, and backend-side secret handling for integrations.",
  },
];

export default async function Page() {
  const { userId, orgId } = await auth();

  if (userId && orgId) {
    redirect("/dashboard");
  }

  if (userId && !orgId) {
    const query = new URLSearchParams({ redirectUrl: "/dashboard" });
    redirect(`/org-selection?${query.toString()}`);
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#061119] text-slate-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_14%_18%,rgba(34,211,238,0.24),transparent_38%),radial-gradient(circle_at_88%_12%,rgba(251,191,36,0.2),transparent_34%),radial-gradient(circle_at_64%_84%,rgba(16,185,129,0.2),transparent_45%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(6,17,25,0.82),rgba(2,10,16,0.98))]" />
      <div className="pointer-events-none absolute -left-32 top-12 size-80 rounded-full border border-cyan-200/20 bg-cyan-300/10 blur-3xl animate-[spin_35s_linear_infinite]" />
      <div className="pointer-events-none absolute -right-24 top-40 size-72 rounded-full border border-amber-100/20 bg-amber-300/10 blur-3xl animate-[pulse_9s_ease-in-out_infinite]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-6 md:px-10 md:py-8">
        <header className="sticky top-0 z-20 flex items-center justify-between rounded-2xl border border-white/10 bg-slate-950/65 px-4 py-3 backdrop-blur-xl md:px-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-2xl bg-cyan-400/20 ring-1 ring-cyan-200/30">
              <span className="text-lg font-semibold text-cyan-100">F</span>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-cyan-100">Federer</p>
              <p className="text-xs text-slate-300/80">AI Customer Support OS</p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 md:flex">
            {sections.map((section) => (
              <Link key={section.href} href={section.href} className="text-sm text-slate-300 transition hover:text-cyan-200">
                {section.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 sm:flex">
            <Button asChild variant="ghost" className="text-slate-100 hover:bg-slate-800/80 hover:text-white">
              <Link href="/sign-in?redirect_url=%2Fdashboard">Log In</Link>
            </Button>
            <Button asChild className="bg-cyan-400 text-slate-950 hover:bg-cyan-300">
              <Link href="/sign-up?redirect_url=%2Fdashboard">Start Free</Link>
            </Button>
          </div>
        </header>

        <main className="mt-10 space-y-14 pb-14 md:space-y-20 md:pb-20">
          <section className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr]">
            <div className="space-y-8">
              <Badge className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-4 py-1 text-cyan-100 hover:bg-cyan-300/25">
                Modern support app for high-growth teams
              </Badge>

              <div className="space-y-5">
                <h1 className="font-serif text-4xl leading-tight text-white md:text-6xl md:leading-[1.03]">
                  One beautiful workspace
                  <span className="block bg-linear-to-r from-cyan-200 via-emerald-200 to-amber-200 bg-clip-text text-transparent">
                    for AI-first customer support
                  </span>
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-slate-200/90 md:text-lg">
                  Federer helps your support team answer faster, stay consistent, and keep a human touch. Unite chat,
                  knowledge, social channels, and agent operations in a single command center designed for real-world
                  customer conversations.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" className="bg-cyan-400 px-6 text-slate-950 hover:bg-cyan-300">
                  <Link href="/sign-up?redirect_url=%2Fdashboard" className="inline-flex items-center gap-2">
                    Launch Support Workspace
                    <ArrowRightIcon className="size-4" />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-slate-500/80 bg-slate-900/70 px-6 text-slate-100 hover:bg-slate-800"
                >
                  <Link href="/sign-in?redirect_url=%2Fdashboard">Open Dashboard</Link>
                </Button>
              </div>

              <ul className="grid gap-2 text-sm text-slate-200/90 sm:grid-cols-2">
                {heroHighlights.map((item) => (
                  <li key={item} className="inline-flex items-center gap-2 rounded-lg bg-slate-900/35 px-3 py-2 ring-1 ring-white/8">
                    <CheckCircle2Icon className="size-4 shrink-0 text-emerald-300" />
                    {item}
                  </li>
                ))}
              </ul>

              <div className="flex gap-3 sm:hidden">
                <Button asChild variant="ghost" className="text-slate-100 hover:bg-slate-800">
                  <Link href="/sign-in?redirect_url=%2Fdashboard">Log In</Link>
                </Button>
                <Button asChild className="bg-cyan-400 text-slate-950 hover:bg-cyan-300">
                  <Link href="/sign-up?redirect_url=%2Fdashboard">Start Free</Link>
                </Button>
              </div>
            </div>

            <div className="grid gap-4">
              <Card className="overflow-hidden border-cyan-100/20 bg-slate-900/75 shadow-[0_24px_70px_rgba(15,23,42,0.45)] backdrop-blur">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-slate-100">
                    Support command center
                    <Badge className="border-emerald-300/30 bg-emerald-300/20 text-emerald-100">Live</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-sm text-slate-200/90">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-slate-800/65 px-3 py-2">
                      <p className="text-xs text-slate-300">Open chats</p>
                      <p className="mt-1 text-xl font-semibold text-white">42</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-slate-800/65 px-3 py-2">
                      <p className="text-xs text-slate-300">AI resolved</p>
                      <p className="mt-1 text-xl font-semibold text-white">67%</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-slate-800/65 px-3 py-2">
                      <p className="text-xs text-slate-300">Avg first reply</p>
                      <p className="mt-1 text-xl font-semibold text-white">18s</p>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-cyan-100/20 bg-cyan-400/10 p-3">
                    <p className="text-xs uppercase tracking-[0.18em] text-cyan-100/90">Active flow</p>
                    <p className="text-sm text-cyan-50">
                      AI drafted response from knowledge base, confidence high, waiting for agent confirmation.
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-3 sm:grid-cols-2">
                <Card className="border-white/10 bg-slate-900/65">
                  <CardContent className="pt-6">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-300">Knowledge coverage</p>
                    <p className="mt-2 text-3xl font-semibold text-white">92%</p>
                    <p className="mt-1 text-sm text-slate-300">Content mapped to support intents</p>
                  </CardContent>
                </Card>
                <Card className="border-white/10 bg-slate-900/65">
                  <CardContent className="pt-6">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-300">Escalation sync</p>
                    <p className="mt-2 text-3xl font-semibold text-white">Real time</p>
                    <p className="mt-1 text-sm text-slate-300">Handovers keep full context</p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </section>

          <section id="product" className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.22em] text-cyan-200">Product Overview</p>
              <h2 className="font-serif text-3xl text-white md:text-4xl">Everything your support app needs, in one flow</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {supportPillars.map((pillar) => (
                <Card key={pillar.title} className="group border-white/10 bg-slate-900/65 transition hover:-translate-y-1 hover:border-cyan-200/40 hover:bg-slate-900/90">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-3 text-lg text-slate-100">
                      <span className="rounded-xl border border-cyan-200/20 bg-cyan-300/10 p-2 text-cyan-100">
                        <pillar.icon className="size-5" />
                      </span>
                      {pillar.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-slate-300">{pillar.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section id="workflow" className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.22em] text-emerald-200">Workflow</p>
              <h2 className="font-serif text-3xl text-white md:text-4xl">From first message to closed ticket in 4 steps</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {supportSteps.map((step, index) => (
                <Card key={step.title} className="border-white/10 bg-slate-900/65">
                  <CardContent className="pt-6">
                    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-800/60 px-3 py-1 text-xs text-slate-200">
                      <CircleDotIcon className="size-3 text-emerald-300" />
                      Step {index + 1}
                    </div>
                    <div className="flex items-start gap-3">
                      <span className="rounded-xl border border-emerald-200/20 bg-emerald-300/10 p-2 text-emerald-100">
                        <step.icon className="size-5" />
                      </span>
                      <div>
                        <h3 className="text-lg font-semibold text-white">{step.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-300">{step.description}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section id="channels" className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div className="space-y-4">
              <p className="text-xs uppercase tracking-[0.22em] text-amber-200">Channels And Integrations</p>
              <h2 className="font-serif text-3xl text-white md:text-4xl">Meet your customers wherever they ask for help</h2>
              <p className="text-base leading-relaxed text-slate-200/90">
                Federer connects the channels your team already uses and gives every conversation the same support
                intelligence, response quality, and escalation logic.
              </p>
              <div className="flex flex-wrap gap-2">
                {channels.map((channel) => (
                  <span
                    key={channel}
                    className="rounded-full border border-amber-100/30 bg-amber-300/10 px-3 py-1 text-sm text-amber-100"
                  >
                    {channel}
                  </span>
                ))}
              </div>
            </div>

            <Card className="border-white/10 bg-slate-900/65">
              <CardContent className="space-y-4 pt-6">
                <div className="rounded-xl border border-white/10 bg-slate-800/55 p-4">
                  <p className="text-xs uppercase tracking-[0.18em] text-slate-300">Conversation timeline</p>
                  <ul className="mt-3 space-y-2 text-sm text-slate-200">
                    <li className="flex items-center justify-between gap-3">
                      <span>Customer asks from widget</span>
                      <span className="text-cyan-200">00:00</span>
                    </li>
                    <li className="flex items-center justify-between gap-3">
                      <span>AI sends grounded answer</span>
                      <span className="text-cyan-200">00:07</span>
                    </li>
                    <li className="flex items-center justify-between gap-3">
                      <span>Specialist joins with context</span>
                      <span className="text-cyan-200">00:32</span>
                    </li>
                    <li className="flex items-center justify-between gap-3">
                      <span>Issue resolved and logged</span>
                      <span className="text-cyan-200">02:14</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-emerald-200/25 bg-emerald-300/10 p-4 text-sm text-emerald-100">
                  Built for teams that care about speed and quality, not just automation volume.
                </div>
              </CardContent>
            </Card>
          </section>

          <section id="results" className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.22em] text-cyan-200">Outcomes</p>
              <h2 className="font-serif text-3xl text-white md:text-4xl">Operational clarity your whole team can feel</h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {resultStats.map((stat) => (
                <Card key={stat.label} className="border-white/10 bg-slate-900/65">
                  <CardContent className="pt-6">
                    <p className="text-xs uppercase tracking-[0.16em] text-slate-300">{stat.label}</p>
                    <p className="mt-2 text-4xl font-semibold text-white">{stat.value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.22em] text-emerald-200">Customer Voice</p>
              <h2 className="font-serif text-3xl text-white md:text-4xl">How support teams describe Federer</h2>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {testimonials.map((item) => (
                <Card key={item.author + item.company} className="border-white/10 bg-slate-900/65">
                  <CardContent className="space-y-4 pt-6">
                    <p className="text-sm leading-relaxed text-slate-200/90">“{item.quote}”</p>
                    <div>
                      <p className="text-sm font-semibold text-white">{item.author}</p>
                      <p className="text-xs uppercase tracking-[0.14em] text-slate-300">{item.company}</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.22em] text-amber-200">FAQ</p>
              <h2 className="font-serif text-3xl text-white md:text-4xl">Questions teams ask before launch</h2>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {faqs.map((faq) => (
                <Card key={faq.question} className="border-white/10 bg-slate-900/65">
                  <CardContent className="pt-6">
                    <h3 className="text-base font-semibold text-white">{faq.question}</h3>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">{faq.answer}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-3xl border border-cyan-100/20 bg-linear-to-r from-cyan-400/20 via-emerald-300/15 to-amber-300/20 p-8 shadow-[0_24px_80px_rgba(2,6,23,0.35)] md:p-12">
            <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl space-y-3">
                <p className="inline-flex items-center gap-2 rounded-full border border-cyan-100/35 bg-cyan-200/15 px-3 py-1 text-xs uppercase tracking-[0.16em] text-cyan-100">
                  <CalendarClockIcon className="size-3" />
                  Ready To Launch
                </p>
                <h2 className="font-serif text-3xl leading-tight text-white md:text-4xl">
                  Build a support experience your customers remember for the right reasons.
                </h2>
                <p className="text-sm leading-relaxed text-slate-100/90 md:text-base">
                  Start with Federer and give your team one intelligent place to resolve conversations with speed,
                  confidence, and care.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" className="bg-white text-slate-950 hover:bg-slate-100">
                  <Link href="/sign-up?redirect_url=%2Fdashboard" className="inline-flex items-center gap-2">
                    Create Workspace
                    <ArrowRightIcon className="size-4" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/50 bg-white/5 text-white hover:bg-white/10">
                  <Link href="/sign-in?redirect_url=%2Fdashboard">I Already Have Access</Link>
                </Button>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
