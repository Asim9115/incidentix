import {
  Activity,
  AlertOctagon,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Cpu,
  FileText,
  Lock,
  Server,
  Terminal,
} from 'lucide-react';
import { useGetAuthOptionsQuery, useGetHealthQuery } from '../store/api/incidentixApi';
import { BrandLogo, Button, StatusBadge } from '../components/ui';

const FEATURES = [
  {
    icon: Server,
    title: 'Linux Server Monitoring',
    description:
      'Track registered Linux hosts with live heartbeat liveness checks, online/offline status transitions, and RAM/disk capacity metadata.',
  },
  {
    icon: Cpu,
    title: 'CPU, Memory & Disk Telemetry',
    description:
      'Collect periodic utilization heartbeats with configurable scrape intervals, time-range historical queries, and threshold lines.',
  },
  {
    icon: FileText,
    title: 'System Log Collection',
    description:
      'Stream journald unit logs and HTTP access logs with cursor-based pagination, service/severity filters, search, and structured JSON payloads.',
  },
  {
    icon: AlertOctagon,
    title: 'Automatic Incident Detection',
    description:
      'Detect sustained CPU, memory, and disk pressure or 4xx/5xx request bursts via fingerprinted incidents without alert storms.',
  },
  {
    icon: Terminal,
    title: 'Incident Investigation Context',
    description:
      'Each incident records a diagnostic snapshot combining host telemetry at detection time, surrounding logs, and top running processes.',
  },
  {
    icon: BellRing,
    title: 'Discord Alert Notifications',
    description:
      'Deliver routed alerts to user or per-server Discord webhooks with optional @mentions and one-click connectivity tests.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Register Host & Select Threshold Preset',
    detail:
      'Create a server profile in Incidentix with a standard, strict, relaxed, or custom threshold preset and receive a one-time ixa- bearer token.',
  },
  {
    step: '02',
    title: 'Pull-Synced Linux Agent Config',
    detail:
      'The Go agent authenticates against POST/GET /v1/agents/config and dynamically syncs scrape intervals and alert thresholds on startup or version bump.',
  },
  {
    step: '03',
    title: 'Stream Telemetry & Logs Over TLS',
    detail:
      'Heartbeats, systemd journald entries, and auto-detected incident snapshots flow directly to Postgres-backed ingestion endpoints.',
  },
  {
    step: '04',
    title: 'Investigate & Resolve',
    detail:
      'Inspect correlated metrics, surrounding logs, and active processes in the console, receive Discord webhook notifications, and mark incidents resolved.',
  },
];

const PREVIEW_BARS = [
  { time: '14:10', cpu: 34, ram: 61 },
  { time: '14:12', cpu: 38, ram: 62 },
  { time: '14:14', cpu: 52, ram: 64 },
  { time: '14:16', cpu: 89, ram: 78, breach: true },
  { time: '14:18', cpu: 93, ram: 81, breach: true },
  { time: '14:20', cpu: 47, ram: 67 },
];

export function LandingPage({ onNavigate, isAuthenticated }) {
  const { data: authOptions, isLoading: loadingAuthOptions } = useGetAuthOptionsQuery();
  const { data: healthData, isError: healthError } = useGetHealthQuery();
  const signupEnabled = authOptions?.signup_enabled ?? true;
  const apiReady = Boolean(healthData?.status === 'ok') && !healthError;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="focus:outline-none"
          >
            <BrandLogo size={20} subtitle="Infrastructure Telemetry" />
          </a>

          <nav aria-label="Landing navigation" className="hidden items-center gap-6 text-xs font-medium text-zinc-400 md:flex">
            <a href="#features" className="hover:text-zinc-100 transition-colors">
              Features
            </a>
            <a href="#architecture" className="hover:text-zinc-100 transition-colors">
              Architecture
            </a>
            <a href="#specs" className="hover:text-zinc-100 transition-colors">
              Technical Specs
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <Button variant="primary" size="sm" onClick={() => onNavigate('/dashboard')}>
                Open Console
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <>
                <Button variant="ghost" size="sm" onClick={() => onNavigate('/login')}>
                  Log In
                </Button>
                {signupEnabled && (
                  <Button variant="primary" size="sm" onClick={() => onNavigate('/signup')}>
                    Get Started
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 rounded border border-zinc-800 bg-[#111113] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                  <Activity className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                  <span>Linux Host Telemetry & Incident Investigation</span>
                </div>

                <h1 className="text-3xl font-semibold tracking-tight text-zinc-100 sm:text-4xl">
                  Monitor Linux servers, inspect system logs, and investigate incidents with full context.
                </h1>

                <p className="max-w-xl text-sm leading-relaxed text-zinc-400">
                  Incidentix pairs a lightweight Go monitoring agent with a centralized Postgres
                  backend to capture host CPU, memory, disk, and journald logs—automatically
                  correlating threshold breaches into actionable incident timelines.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {isAuthenticated ? (
                    <Button variant="primary" size="lg" onClick={() => onNavigate('/dashboard')}>
                      Go to Dashboard
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  ) : (
                    <>
                      {signupEnabled ? (
                        <Button variant="primary" size="lg" onClick={() => onNavigate('/signup')}>
                          Get Started
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      ) : (
                        <Button variant="primary" size="lg" onClick={() => onNavigate('/login')}>
                          Operator Log In
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )}
                      {signupEnabled && (
                        <Button variant="secondary" size="lg" onClick={() => onNavigate('/login')}>
                          Log In
                        </Button>
                      )}
                    </>
                  )}
                </div>

                {!loadingAuthOptions && !signupEnabled && !isAuthenticated && (
                  <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Public sign-ups are currently disabled on this deployment. Sign in with an
                      admin-provisioned account.
                    </span>
                  </p>
                )}
              </div>

              {/* Representative Product Console Preview (clearly labeled as preview) */}
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-lg border border-zinc-800 bg-[#111113]">
                  <div className="flex items-center justify-between border-b border-zinc-800 bg-[#0d0d0f] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-300">
                      <span className="font-mono text-zinc-400">incidentix://console</span>
                    </div>
                    <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                      UI Architecture Preview
                    </span>
                  </div>

                  <div className="space-y-4 p-4">
                    {/* Representative host status strip */}
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded border border-zinc-800 bg-[#09090b] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Host Status
                        </div>
                        <div className="mt-1.5">
                          <StatusBadge value="online" />
                        </div>
                      </div>
                      <div className="rounded border border-zinc-800 bg-[#09090b] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Preset
                        </div>
                        <div className="mt-1.5 font-mono text-xs font-medium text-zinc-200">
                          standard (v3)
                        </div>
                      </div>
                      <div className="rounded border border-zinc-800 bg-[#09090b] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Incident
                        </div>
                        <div className="mt-1.5">
                          <StatusBadge value="open" />
                        </div>
                      </div>
                    </div>

                    {/* Representative telemetry bar sequence */}
                    <div className="rounded border border-zinc-800 bg-[#09090b] p-3">
                      <div className="mb-2 flex items-center justify-between text-[11px]">
                        <span className="font-medium text-zinc-300">
                          Sample Telemetry Correlation (CPU vs Threshold 80%)
                        </span>
                        <span className="font-mono text-zinc-500">Illustrative</span>
                      </div>
                      <div className="grid grid-cols-6 gap-2 pt-2">
                        {PREVIEW_BARS.map((bar) => (
                          <div key={bar.time} className="space-y-1.5">
                            <div className="flex h-16 items-end rounded bg-zinc-900/90 p-1">
                              <div
                                className={`w-full rounded-sm ${
                                  bar.breach ? 'bg-red-500/80' : 'bg-zinc-400/75'
                                }`}
                                style={{ height: `${bar.cpu}%` }}
                              />
                            </div>
                            <div className="text-center font-mono text-[10px] text-zinc-500 tabular-nums">
                              {bar.time}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Representative correlated log / process trace */}
                    <div className="rounded border border-zinc-800 bg-[#09090b] p-3 font-mono text-[11px] text-zinc-400 space-y-1">
                      <div className="flex items-center justify-between text-zinc-300">
                        <span>POST /v1/agents/incidents -&gt; fingerprinted alert</span>
                        <span className="text-red-400">critical</span>
                      </div>
                      <div className="truncate text-zinc-500">
                        snapshot: cpu=93.2% mem=81.4% top_proc=postgres(pid 4182)
                      </div>
                      <div className="truncate text-zinc-500">
                        journald: systemd[1] oom-killer threshold warning matched window
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="border-b border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Built for deterministic host observability
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Every workflow in the frontend maps directly to Incidentix backend ingestion,
                query, and alert-routing endpoints.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-lg border border-zinc-800/90 bg-[#111113] p-4 space-y-2.5"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded border border-zinc-800 bg-[#09090b] text-zinc-300">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-medium text-zinc-100">{feat.title}</h3>
                    <p className="text-xs leading-relaxed text-zinc-400">{feat.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="architecture" className="border-b border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
                Agent-to-Server Architecture
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Zero manual threshold config files on every machine—configure presets centrally in
                Incidentix and let agents synchronize on every heartbeat cycle.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-lg border border-zinc-800/90 bg-[#111113] p-4 space-y-2"
                >
                  <span className="font-mono text-xs font-semibold text-zinc-500">
                    STEP {item.step}
                  </span>
                  <h3 className="text-sm font-medium text-zinc-100">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-zinc-400">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Technical Specs */}
        <section id="specs">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-lg border border-zinc-800/90 bg-[#111113] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Security & Reliability Model
                </h2>
                <ul className="space-y-2 text-xs text-zinc-400">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>
                      SHA-256 hashed opaque session (<code className="text-zinc-300">ixs-</code>) and agent (<code className="text-zinc-300">ixa-</code>) bearer tokens stored securely in PostgreSQL.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>
                      Per-endpoint token-bucket rate limiting and strict JSON request size caps on ingestion routes.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>
                      SSRF-validated HTTPS Discord webhook URLs with per-server overrides and user mentions.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>
                      Automated retention cleanup for old telemetry, logs, resolved incidents, and expired sessions.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="rounded-lg border border-zinc-800/90 bg-[#111113] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Supported Backend API Surfaces
                </h2>
                <div className="grid grid-cols-1 gap-2 font-mono text-[11px] text-zinc-400 sm:grid-cols-2">
                  <div className="rounded border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                    /v1/auth/* — Sessions & Webhooks
                  </div>
                  <div className="rounded border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                    /v1/servers/* — Fleet & Presets
                  </div>
                  <div className="rounded border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                    /v1/metrics — Range Time Series
                  </div>
                  <div className="rounded border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                    /v1/logs — Cursor Log Explorer
                  </div>
                  <div className="rounded border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                    /v1/incidents/:id — Snapshots & Procs
                  </div>
                  <div className="rounded border border-zinc-800/80 bg-[#09090b] px-3 py-2">
                    /v1/admin/* — Role-Gated Ops
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-zinc-800/90 bg-[#0d0d0f]">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-zinc-200">Incidentix</span>
            <span>Linux Infrastructure Monitoring & Incident Investigation</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiReady ? 'bg-emerald-400' : 'bg-zinc-600'
                }`}
                aria-hidden="true"
              />
              <span>{apiReady ? 'Backend Healthy' : 'Backend Status Unknown'}</span>
            </span>
            <a
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/login');
              }}
              className="hover:text-zinc-200"
            >
              Log In
            </a>
            {signupEnabled && (
              <a
                href="/signup"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/signup');
                }}
                className="hover:text-zinc-200"
              >
                Sign Up
              </a>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
