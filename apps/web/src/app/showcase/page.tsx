'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  BookOpen,
  Bot,
  Check,
  Radio,
  Send,
  X,
  CreditCard,
  Wallet,
} from 'lucide-react';

type Currency = 'USD' | 'UZS' | 'EUR';
type PaymentMethod = 'card' | 'uzum_payme' | 'telegram';

const PRICING = {
  starter: {
    USD: { monthly: '$29', annual: '$24' },
    UZS: { monthly: "370,000 so'm", annual: "299,000 so'm" },
    EUR: { monthly: '€27', annual: '€22' },
  },
  pro: {
    USD: { monthly: '$79', annual: '$64' },
    UZS: { monthly: "990,000 so'm", annual: "790,000 so'm" },
    EUR: { monthly: '€74', annual: '€59' },
  },
  enterprise: {
    USD: { monthly: '$199', annual: '$159' },
    UZS: { monthly: "2,490,000 so'm", annual: "1,990,000 so'm" },
    EUR: { monthly: '€185', annual: '€149' },
  },
};

export default function ShowcasePage() {
  const [annualBilling, setAnnualBilling] = useState(true);
  const [currency, setCurrency] = useState<Currency>('USD');

  // Inquiry / Demo Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState('Academy Pro');
  const [paymentPreference, setPaymentPreference] = useState<PaymentMethod>('card');
  const [academyName, setAcademyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [emailOrTelegram, setEmailOrTelegram] = useState('');
  const [studentCount, setStudentCount] = useState('20 - 50 Students');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  function openDemoModal(tier: string) {
    setSelectedTier(tier);
    setSubmitted(false);
    setStatusError(null);
    setIsModalOpen(true);
  }

  async function handleInquirySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!contactName.trim() || !emailOrTelegram.trim()) {
      setStatusError('Please provide your name and email or Telegram handle.');
      return;
    }

    try {
      setSubmitting(true);
      setStatusError(null);
      const paymentLabel =
        paymentPreference === 'card'
          ? 'Card / Stripe / International'
          : paymentPreference === 'uzum_payme'
          ? 'Payme / Click / Uzum Bank (UZS)'
          : 'Telegram Direct Invoice';

      const res = await fetch('/api/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          academyName: academyName.trim() || undefined,
          contactName: contactName.trim(),
          emailOrTelegram: emailOrTelegram.trim(),
          studentCount,
          tier: selectedTier,
          billingCycle: annualBilling ? 'Annual (Save 20%)' : 'Monthly',
          currency,
          paymentPreference: paymentLabel,
          notes: notes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send inquiry');
      }

      setSubmitted(true);
    } catch (err: any) {
      setStatusError(err.message || 'Failed to submit inquiry');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-20 pb-20">
      {/* SECTION 1: HERO HEADER */}
      <section className="max-w-5xl mx-auto pt-8 sm:pt-12 px-4 space-y-10">
        <div className="space-y-5 max-w-2xl">
          <h1 className="text-4xl sm:text-5xl font-medium text-white tracking-tight leading-[1.08]">
            Track Codeforces classes without spreadsheets
          </h1>

          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-xl">
            Monitor student submissions, verify homework problem sets against Accepted verdicts, sync contest ratings, and send updates through Telegram.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => openDemoModal('Academy Pro ($79/mo)')}
              className="btn-primary h-11 px-6 text-sm"
            >
              <span>Request academy pilot</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>

            <Link
              href="/"
              className="inline-flex items-center justify-center h-11 px-6 rounded-lg bg-[#1a1e28] hover:bg-[#222734] border border-white/10 text-zinc-100 font-medium text-sm transition-colors"
            >
              Open live dashboard
            </Link>
          </div>
        </div>

        {/* Concrete Product Capabilities */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-8 border-t border-white/[0.08]">
          <div className="p-4 rounded-xl bg-[#11141c] border border-white/[0.08]">
            <div className="text-lg font-medium text-white font-mono">API sync</div>
            <div className="text-xs text-zinc-400 mt-1">Official Codeforces ratings and verdicts</div>
          </div>
          <div className="p-4 rounded-xl bg-[#11141c] border border-white/[0.08]">
            <div className="text-lg font-medium text-white font-mono">AC checks</div>
            <div className="text-xs text-zinc-400 mt-1">Automatic problem set verification</div>
          </div>
          <div className="p-4 rounded-xl bg-[#11141c] border border-white/[0.08]">
            <div className="text-lg font-medium text-white font-mono">Telegram</div>
            <div className="text-xs text-zinc-400 mt-1">Contest alerts and coach digests</div>
          </div>
          <div className="p-4 rounded-xl bg-[#11141c] border border-white/[0.08]">
            <div className="text-lg font-medium text-white font-mono">CSV export</div>
            <div className="text-xs text-zinc-400 mt-1">Rosters, logs, and topic reports</div>
          </div>
        </div>
      </section>

      {/* SECTION 2: CORE VALUE PROPOSITIONS */}
      <section className="space-y-8 max-w-5xl mx-auto px-4">
        <div className="space-y-2">
          <span className="text-xs font-medium text-zinc-400">Built for coaches</span>
          <h2 className="text-2xl sm:text-3xl font-medium text-white tracking-tight">
            Everything your coaching staff needs
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Card 1 */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <div className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-300">
              <Radio className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h3 className="text-base font-medium text-white">Live telemetry and solvers</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Real-time submission feed tracks who is working, stuck, or silent, with problem difficulty tags, verdicts, and rating deltas.
            </p>
            <ul className="space-y-2 text-xs text-zinc-300 pt-3 border-t border-white/[0.08]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span>No manual spreadsheet tracking</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span>Sticking points flagged automatically</span>
              </li>
            </ul>
          </div>

          {/* Card 2 */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <div className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-300">
              <BookOpen className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h3 className="text-base font-medium text-white">Homework and problem sets</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Assign targeted Div. 2/3 problem sets with deadlines. Cross-referencing marks problems solved as soon as a student gets Accepted.
            </p>
            <ul className="space-y-2 text-xs text-zinc-300 pt-3 border-t border-white/[0.08]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span>Individual solver checklists</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span>Copy-ready Telegram announcements</span>
              </li>
            </ul>
          </div>

          {/* Card 3 */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <div className="w-10 h-10 rounded-lg bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-zinc-300">
              <Bot className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h3 className="text-base font-medium text-white">Telegram bot</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Students join with a class code and coaches receive upcoming round alerts, student questions, and instant leaderboard queries.
            </p>
            <ul className="space-y-2 text-xs text-zinc-300 pt-3 border-t border-white/[0.08]">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span>Guided /join and /start flows</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span>Automated contest round notices</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION 3: COMMERCIAL PRICING TIERS */}
      <section className="space-y-8 max-w-5xl mx-auto px-4">
        <div className="space-y-3">
          <span className="text-xs font-medium text-zinc-400">Packages</span>
          <h2 className="text-2xl sm:text-3xl font-medium text-white tracking-tight">
            Simple pricing
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">Equip your coaching team with focused classroom tooling.</p>

          {/* Billing & Currency Controls */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {/* Billing Switch */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#11141c] border border-white/[0.08] text-xs">
              <button
                type="button"
                onClick={() => setAnnualBilling(false)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  !annualBilling ? 'bg-[#1a1e28] text-white border border-white/[0.12]' : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnualBilling(true)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1.5 ${
                  annualBilling ? 'bg-[#1a1e28] text-white border border-white/[0.12]' : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                <span>Annual</span>
                <span className="text-[11px] text-emerald-400 font-mono">-20%</span>
              </button>
            </div>

            {/* Currency Selector */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#11141c] border border-white/[0.08] text-xs">
              {(['USD', 'UZS', 'EUR'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                    currency === code ? 'bg-[#1a1e28] text-white border border-white/[0.12]' : 'text-zinc-400 hover:text-white border border-transparent'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          {/* Plan 1: Starter */}
          <div className="glass-panel p-6 rounded-2xl flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-xs text-zinc-400">Independent coach</span>
                <h3 className="text-xl font-medium text-white mt-1">Starter</h3>
                <p className="text-xs text-zinc-400 mt-1">For solo tutors and small competitive programming clubs.</p>
              </div>

              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-medium text-white font-mono">
                  {PRICING.starter[currency][annualBilling ? 'annual' : 'monthly']}
                </span>
                <span className="text-xs text-zinc-400">/ month</span>
              </div>

              <ul className="space-y-2.5 text-xs text-zinc-300 pt-4 border-t border-white/[0.08]">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>1 active classroom</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Up to 30 enrolled students</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Live leaderboard and roster</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Telegram bot integration</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>CSV roster exports</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => openDemoModal(`Starter (${PRICING.starter[currency][annualBilling ? 'annual' : 'monthly']}/mo)`)}
              className="w-full py-2.5 rounded-lg bg-[#1a1e28] hover:bg-[#222734] border border-white/10 text-white font-medium text-xs transition-colors"
            >
              Start coach pilot
            </button>
          </div>

          {/* Plan 2: Academy Pro (Featured) */}
          <div className="glass-panel p-6 rounded-2xl border-blue-500/50 bg-[#141822] flex flex-col justify-between space-y-6 relative">
            <div className="absolute -top-2.5 left-6 px-2.5 py-0.5 rounded bg-blue-600 text-white text-xs font-medium">
              Popular
            </div>

            <div className="space-y-4">
              <div>
                <span className="text-xs text-blue-400">CP academy</span>
                <h3 className="text-xl font-medium text-white mt-1">Academy Pro</h3>
                <p className="text-xs text-zinc-400 mt-1">For competitive programming centers and Olympiad teams.</p>
              </div>

              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-medium text-white font-mono">
                  {PRICING.pro[currency][annualBilling ? 'annual' : 'monthly']}
                </span>
                <span className="text-xs text-zinc-400">/ month</span>
              </div>

              <ul className="space-y-2.5 text-xs text-zinc-200 pt-4 border-t border-white/[0.08]">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" strokeWidth={1.5} />
                  <span>Unlimited classrooms</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" strokeWidth={1.5} />
                  <span>Up to 150 students</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" strokeWidth={1.5} />
                  <span>Auto-graded problem sets</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" strokeWidth={1.5} />
                  <span>AI coach diagnostics</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" strokeWidth={1.5} />
                  <span>Printable report cards</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" strokeWidth={1.5} />
                  <span>Telegram round reminders</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => openDemoModal(`Academy Pro (${PRICING.pro[currency][annualBilling ? 'annual' : 'monthly']}/mo)`)}
              className="btn-primary w-full py-2.5"
            >
              Start 14-day pilot
            </button>
          </div>

          {/* Plan 3: Enterprise */}
          <div className="glass-panel p-6 rounded-2xl flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <span className="text-xs text-zinc-400">Universities and national teams</span>
                <h3 className="text-xl font-medium text-white mt-1">Enterprise</h3>
                <p className="text-xs text-zinc-400 mt-1">Custom infrastructure for high-scale CP bootcamps and universities.</p>
              </div>

              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-3xl font-medium text-white font-mono">
                  {PRICING.enterprise[currency][annualBilling ? 'annual' : 'monthly']}
                </span>
                <span className="text-xs text-zinc-400">/ month</span>
              </div>

              <ul className="space-y-2.5 text-xs text-zinc-300 pt-4 border-t border-white/[0.08]">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Unlimited students and coaches</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Dedicated bot instance and domain</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Custom export integrations</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>ACMP.ru and Codeforces sync</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                  <span>Dedicated support SLA</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => openDemoModal(`Enterprise (${PRICING.enterprise[currency][annualBilling ? 'annual' : 'monthly']}/mo)`)}
              className="w-full py-2.5 rounded-lg bg-[#1a1e28] hover:bg-[#222734] border border-white/10 text-white font-medium text-xs transition-colors"
            >
              Contact sales
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 4: FINAL CALL TO ACTION */}
      <section className="glass-panel rounded-2xl p-8 sm:p-10 max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <h2 className="text-2xl font-medium text-white tracking-tight">
            Ready to move your class off spreadsheets?
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-lg">
            Runs on Vercel with direct Codeforces synchronization and Telegram alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => openDemoModal('Academy Pro ($79/mo)')}
            className="btn-primary px-5 py-2.5"
          >
            Request academy pilot
          </button>
          <Link
            href="/"
            className="px-5 py-2.5 rounded-lg bg-[#1a1e28] hover:bg-[#222734] border border-white/10 text-white font-medium text-xs transition-colors"
          >
            Open dashboard
          </Link>
        </div>
      </section>

      {/* INTERACTIVE DEMO & INQUIRY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="glass-panel w-full max-w-lg rounded-3xl border border-white/15 p-6 sm:p-8 space-y-6 shadow-2xl relative">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-5 h-5" />
            </button>

            {submitted ? (
              <div className="text-center py-6 space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-medium text-white tracking-tight">Pilot request received</h3>
                  <p className="text-xs text-zinc-300 max-w-xs mx-auto">
                    An alert has been sent to Coach Abubakr. We will reach out to activate your classroom.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] text-xs text-zinc-300 space-y-2">
                  <p className="font-semibold text-white">Need an immediate setup?</p>
                  <p>Message lead instructor directly on Telegram:</p>
                  <a
                    href="https://t.me/AbubakrJ"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 font-semibold border border-blue-500/30 transition"
                  >
                    <Bot className="w-4 h-4" />
                    <span>Chat with @AbubakrJ on Telegram</span>
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleInquirySubmit} className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
                      {selectedTier}
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      {annualBilling ? 'Annual Billing (-20%)' : 'Monthly Billing'}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-zinc-300 border border-white/15">
                      {currency}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white tracking-tight">
                    Request an Academy Pilot
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Get full access to automated problem set grading and Telegram bot automation.
                  </p>
                </div>

                {statusError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
                    {statusError}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">Academy / School / Organization</label>
                    <input
                      type="text"
                      placeholder="e.g. Tashkent STEM Academy"
                      value={academyName}
                      onChange={(e) => setAcademyName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-300">Your Full Name *</label>
                      <input
                        required
                        type="text"
                        placeholder="e.g. Sardor Umarov"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-zinc-300">Email or Telegram *</label>
                      <input
                        required
                        type="text"
                        placeholder="e.g. @sardor or email"
                        value={emailOrTelegram}
                        onChange={(e) => setEmailOrTelegram(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">Estimated Student Cohort Size</label>
                    <select
                      value={studentCount}
                      onChange={(e) => setStudentCount(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white focus:outline-none focus:border-blue-500 transition"
                    >
                      <option value="10 - 25 Students" className="bg-zinc-900">10 - 25 Students</option>
                      <option value="25 - 60 Students" className="bg-zinc-900">25 - 60 Students (Academy Pro)</option>
                      <option value="60 - 150 Students" className="bg-zinc-900">60 - 150 Students</option>
                      <option value="150+ Students (Enterprise)" className="bg-zinc-900">150+ Students (Enterprise Custom)</option>
                    </select>
                  </div>

                  {/* Payment Preference Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-zinc-300">Preferred Billing & Payment Method</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentPreference('card')}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 ${
                          paymentPreference === 'card'
                            ? 'bg-blue-600/20 border-blue-500 text-white shadow-sm'
                            : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <CreditCard className="w-4 h-4 text-blue-400 shrink-0" />
                        <div className="leading-tight">
                          <div className="text-[11px] font-bold">Card / Stripe</div>
                          <div className="text-[9px] text-zinc-500">Visa, Mastercard</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentPreference('uzum_payme')}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 ${
                          paymentPreference === 'uzum_payme'
                            ? 'bg-purple-600/20 border-purple-500 text-white shadow-sm'
                            : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Wallet className="w-4 h-4 text-purple-400 shrink-0" />
                        <div className="leading-tight">
                          <div className="text-[11px] font-bold">Payme / Uzum</div>
                          <div className="text-[9px] text-zinc-500">Click & UZS Bank</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentPreference('telegram')}
                        className={`p-2.5 rounded-xl border text-left transition flex items-center gap-2 ${
                          paymentPreference === 'telegram'
                            ? 'bg-emerald-600/20 border-emerald-500 text-white shadow-sm'
                            : 'bg-black/40 border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Bot className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="leading-tight">
                          <div className="text-[11px] font-bold">Telegram Invoice</div>
                          <div className="text-[9px] text-zinc-500">Direct Bot Invoice</div>
                        </div>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-zinc-300">Specific Goals or Notes (Optional)</label>
                    <textarea
                      rows={2}
                      placeholder="e.g. We are training 30 high schoolers for the National Olympiad."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500 transition"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs text-zinc-400 hover:text-white transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg shadow-blue-600/30 transition active:scale-[0.98] disabled:opacity-50 flex items-center gap-2"
                  >
                    {submitting ? 'Sending Request...' : 'Submit Pilot Request'}
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
