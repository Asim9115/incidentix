import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  BellRing,
  Check,
  Copy,
  Cpu,
  FileText,
  Server,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { useGetAuthOptionsQuery, useGetHealthQuery } from '../store/api/incidentixApi';
import { BrandLogo, Button } from '../components/ui';

const INSTALL_COMMANDS = [
  'git clone https://github.com/asim9115/incidentix.git',
  'cd incidentix',
  'mkdir -p bin',
  'go build -o bin/incidentix-agent ./cmd/agent',
  'sudo ./packaging/install.sh ./bin/incidentix-agent',
].join('\n');
const AGENT_CONFIG = [
  'sudoedit /etc/incidentix/agent.env',
  '',
  '# Set these values in the file:',
  'AUTH_TOKEN="paste-the-server-token"',
  'SERVER_URL="https://your-api-host"',
  'LOG_UNIT="your-app.service"',
].join('\n');
const START_COMMANDS = [
  'sudo chown root:incidentix /etc/incidentix/agent.env',
  'sudo chmod 0640 /etc/incidentix/agent.env',
  'sudo systemctl enable --now incidentix-agent',
  'sudo systemctl status incidentix-agent',
].join('\n');

function CopyCodeBlock({ code, compact = false }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="mt-3 overflow-hidden border border-zinc-800 bg-[#0d0f0e]">
      <div className="flex justify-end border-b border-zinc-800 px-2 py-1">
        <button type="button" onClick={handleCopy} aria-label={copied ? 'Copied commands' : 'Copy commands'} className="inline-flex items-center gap-1.5 px-1.5 py-1 text-[10px] text-zinc-500 transition-colors hover:text-zinc-200">
          {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={"overflow-x-auto px-4 font-mono text-[11px] leading-6 text-zinc-300 " + (compact ? 'py-2.5' : 'py-3')}><code>{code}</code></pre>
    </div>
  );
}

const CAPABILITIES = [
  {
    icon: Activity,
    title: 'Host metrics',
    description: 'CPU, memory and disk samples with history and configurable thresholds.',
  },
  {
    icon: FileText,
    title: 'System logs',
    description: 'Search and filter collected journald and HTTP logs by host and severity.',
  },
  {
    icon: ShieldAlert,
    title: 'Incident context',
    description: 'Review the metric snapshot, nearby logs and process details captured at detection.',
  },
  {
    icon: BellRing,
    title: 'Alert routing',
    description: 'Send incident notifications through your configured Discord webhook.',
  },
];

const FLOW = [
  { number: '01', title: 'Register a server', text: 'In the console, choose Register Server, enter a name, and copy the token. It is shown once.' },
  { number: '02', title: 'Build and install', text: 'On a Linux host with Go and systemd, clone this repository and build the agent.' },
  { number: '03', title: 'Configure and start', text: 'Set the API URL and copied token, then enable the systemd service.' },
];

function ArchitecturePreview() {
  return (
    <div className="relative overflow-hidden border border-zinc-800 bg-[#0d0f0e]">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-2 text-xs text-zinc-300">
          <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" aria-hidden="true" />
          Signal path
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[.12em] text-zinc-600">System overview</span>
      </div>
      <div className="grid gap-px bg-zinc-800 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <div className="min-h-40 bg-[#0d0f0e] p-5">
          <Server className="mb-8 h-4 w-4 text-zinc-500" strokeWidth={1.6} aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-200">Linux host</p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">Agent collects host metrics and system logs.</p>
        </div>
        <div className="hidden items-center bg-[#0d0f0e] px-2 text-zinc-600 sm:flex" aria-hidden="true">
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <div className="min-h-40 bg-[#0d0f0e] p-5">
          <Terminal className="mb-8 h-4 w-4 text-zinc-500" strokeWidth={1.6} aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-200">Incidentix API</p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">Receives telemetry and evaluates incident rules.</p>
        </div>
        <div className="hidden items-center bg-[#0d0f0e] px-2 text-zinc-600 sm:flex" aria-hidden="true">
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
        </div>
        <div className="min-h-40 bg-[#0d0f0e] p-5">
          <Cpu className="mb-8 h-4 w-4 text-zinc-500" strokeWidth={1.6} aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-200">Operator console</p>
          <p className="mt-1 text-xs leading-5 text-zinc-500">Explore the data your hosts have actually sent.</p>
        </div>
      </div>
    </div>
  );
}

export function LandingPage({ onNavigate, isAuthenticated }) {
  const { data: authOptions, isLoading: loadingAuthOptions } = useGetAuthOptionsQuery();
  const { data: healthData, isError: healthError } = useGetHealthQuery();
  const signupEnabled = authOptions?.signup_enabled ?? true;
  const apiReady = Boolean(healthData?.status === 'ok') && !healthError;

  return (
    <div className="min-h-screen bg-[#090a09] text-zinc-100">
      <header className="border-b border-zinc-800/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <button type="button" onClick={() => onNavigate('/')} className="text-left" aria-label="Incidentix home">
            <BrandLogo size={21} />
          </button>
          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-xs text-zinc-500 md:flex">
            <a href="#capabilities" className="transition-colors hover:text-zinc-200">Capabilities</a>
            <a href="#workflow" className="transition-colors hover:text-zinc-200">How it works</a>
            <a
              href="https://github.com/asim9115/incidentix"
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-zinc-200"
            >
              GitHub
            </a>
          </nav>
          <div className="flex items-center gap-4">
            {isAuthenticated ? (
              <Button variant="primary" size="sm" onClick={() => onNavigate('/dashboard')}>Open console <ArrowRight className="h-3.5 w-3.5" /></Button>
            ) : (
              <>
                <button type="button" onClick={() => onNavigate('/login')} className="text-xs text-zinc-400 transition-colors hover:text-white">Log in</button>
                {signupEnabled && <Button variant="primary" size="sm" onClick={() => onNavigate('/signup')}>Create account <ArrowRight className="h-3.5 w-3.5" /></Button>}
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="border-b border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-5 pb-16 pt-16 sm:px-8 sm:pb-20 sm:pt-24">
            <div className="mb-10 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.16em] text-zinc-500">
              <span className="h-px w-6 bg-zinc-600" aria-hidden="true" /> Linux observability, with context
            </div>
            <div className="grid gap-12 lg:grid-cols-[.9fr_1.1fr] lg:items-end">
              <div>
                <h1 className="max-w-xl text-[2.6rem] font-medium leading-[1.08] tracking-[-.045em] text-zinc-100 sm:text-5xl">
                  Know what happened on your servers.
                </h1>
                <p className="mt-6 max-w-lg text-sm leading-7 text-zinc-400">
                  Incidentix collects Linux host metrics and system logs, then brings the evidence together when an incident needs investigation.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  {isAuthenticated ? (
                    <Button variant="primary" size="lg" onClick={() => onNavigate('/dashboard')}>Go to console <ArrowRight className="h-4 w-4" /></Button>
                  ) : signupEnabled ? (
                    <Button variant="primary" size="lg" onClick={() => onNavigate('/signup')}>Get started <ArrowRight className="h-4 w-4" /></Button>
                  ) : (
                    <Button variant="primary" size="lg" onClick={() => onNavigate('/login')}>Log in <ArrowRight className="h-4 w-4" /></Button>
                  )}
                  {!isAuthenticated && signupEnabled && <button type="button" onClick={() => onNavigate('/login')} className="text-sm text-zinc-400 transition-colors hover:text-zinc-100">I already have an account</button>}
                </div>
                {!loadingAuthOptions && !signupEnabled && !isAuthenticated && <p className="mt-4 text-xs text-zinc-600">Account creation is disabled for this deployment.</p>}
              </div>
              <ArchitecturePreview />
            </div>
          </div>
        </section>

        <section id="capabilities" className="border-b border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="grid gap-8 md:grid-cols-[.7fr_1.3fr]">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[.16em] text-zinc-600">What it gives you</p>
                <h2 className="mt-3 max-w-xs text-2xl font-medium tracking-tight">Signals you can investigate.</h2>
              </div>
              <div className="grid sm:grid-cols-2">
                {CAPABILITIES.map(({ icon: Icon, title, description }, index) => (
                  <article key={title} className={`border-t border-zinc-800 py-5 sm:px-5 ${index % 2 ? 'sm:border-l' : ''}`}>
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-zinc-500" strokeWidth={1.6} aria-hidden="true" />
                      <h3 className="text-sm font-medium text-zinc-200">{title}</h3>
                    </div>
                    <p className="mt-2 pl-[26px] text-xs leading-6 text-zinc-500">{description}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="workflow" className="border-b border-zinc-800/80">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[.16em] text-zinc-600">Linux agent setup</p>
                <h2 className="mt-3 text-2xl font-medium tracking-tight">Install and configure a host</h2>
              </div>
              <p className="max-w-sm text-xs leading-6 text-zinc-500">The current install path builds from source. You’ll need Go and a systemd based Linux host.</p>
            </div>
            <div className="mt-9 grid gap-0 border-y border-zinc-800 md:grid-cols-3">
              {FLOW.map((item, index) => (
                <article key={item.number} className={`py-5 md:pr-7 ${index > 0 ? 'border-t border-zinc-800 md:border-l md:border-t-0 md:pl-7' : ''}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] tracking-widest text-zinc-600">{item.number}</span>
                    <ArrowDownRight className="h-4 w-4 text-zinc-700" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-sm font-medium text-zinc-200">{item.title}</h3>
                  <p className="mt-2 text-xs leading-6 text-zinc-500">{item.text}</p>
                </article>
              ))}
            </div>
            <div className="mt-8 grid gap-6 lg:grid-cols-2">
              <div>
                <h3 className="text-xs font-medium text-zinc-300">Build and install</h3>
                <p className="mt-1 text-xs leading-5 text-zinc-500">Run from the Linux host you want to monitor:</p>
                <CopyCodeBlock code={INSTALL_COMMANDS} />
              </div>
              <div>
                <h3 className="text-xs font-medium text-zinc-300">Set credentials and start</h3>
                <p className="mt-1 text-xs leading-5 text-zinc-500">Edit the environment file with the token from step 1 and your API base URL:</p>
                <CopyCodeBlock code={AGENT_CONFIG} />
                <p className="mt-2 text-xs leading-5 text-zinc-500">Set <code className="font-mono text-zinc-400">LOG_UNIT</code> to the systemd unit whose logs you want collected. Then start the service:</p>
                <CopyCodeBlock code={START_COMMANDS} compact />
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-12 sm:px-8">
            <div className="flex items-center gap-3 text-xs text-zinc-500">
              <span className={`h-1.5 w-1.5 rounded-full ${apiReady ? 'bg-emerald-500' : 'bg-zinc-600'}`} aria-hidden="true" />
              {apiReady ? 'API available' : 'API status unavailable'}
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs text-zinc-600">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3" aria-hidden="true" /> Linux agent</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3" aria-hidden="true" /> Metrics and logs</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3 w-3" aria-hidden="true" /> Incident timeline</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800/80">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-5 text-[11px] text-zinc-600 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>Incidentix · Linux infrastructure monitoring</span>
          <div className="flex gap-5">
            <a href="#capabilities" className="hover:text-zinc-300">Capabilities</a>
            <a href="#workflow" className="hover:text-zinc-300">How it works</a>
            {!isAuthenticated && <button type="button" onClick={() => onNavigate('/login')} className="hover:text-zinc-300">Log in</button>}
          </div>
        </div>
      </footer>
    </div>
  );
}
