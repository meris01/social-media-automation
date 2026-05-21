import { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Clipboard,
  FileText,
  Image,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Radio,
  RefreshCw,
  Send,
  Settings,
  Sheet,
  ShieldCheck,
  TriangleAlert,
  Workflow
} from 'lucide-react';
import './styles.css';

const browserOrigin = typeof window === 'undefined' ? '' : window.location.origin;
const API_BASE = import.meta.env.VITE_API_BASE || (
  browserOrigin.includes('5173') ? 'http://localhost:4100' : browserOrigin
);

const emptySettings = {
  falApiKey: '',
  uploadPostApiKey: '',
  uploadPostUser: '',
  googleClientId: '',
  googleClientSecret: '',
  googleRedirectUri: 'http://localhost:4100/api/google/callback',
  googleSheetId: '',
  googleSheetTab: 'Automation Log',
  redditSubreddit: '',
  facebookPageId: '',
  wordpressUrl: '',
  enabledPlatforms: {
    instagram: true,
    facebook: true,
    reddit: true,
    google_business: true,
    wordpress: true
  }
};

const navigation = [
  ['overview', 'Overview', LayoutDashboard],
  ['queue', 'Approval Queue', FileText],
  ['settings', 'Settings', Settings],
  ['webhook', 'Webhook', Workflow]
];

const platformOptions = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['reddit', 'Reddit'],
  ['google_business', 'Google Business'],
  ['wordpress', 'WordPress']
];

function statusTone(status) {
  if (['PUBLISHED', 'AWAITING_APPROVAL'].includes(status)) return 'good';
  if (['NEEDS_ATTENTION', 'PARTIALLY_PUBLISHED'].includes(status)) return 'warn';
  return 'busy';
}

function App() {
  const [settings, setSettings] = useState(emptySettings);
  const [jobs, setJobs] = useState([]);
  const [activeJobId, setActiveJobId] = useState(null);
  const [activeView, setActiveView] = useState('overview');
  const [runtime, setRuntime] = useState({
    baseUrl: API_BASE,
    webhookUrl: `${API_BASE}/api/webhook/content`,
    googleRedirectUri: `${API_BASE}/api/google/callback`
  });
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState('');

  const activeJob = useMemo(
    () => jobs.find((job) => job.job_id === activeJobId) || jobs[0],
    [jobs, activeJobId]
  );

  const metrics = useMemo(() => ({
    total: jobs.length,
    ready: jobs.filter((job) => job.status === 'AWAITING_APPROVAL').length,
    processing: jobs.filter((job) => ['PROCESSING', 'GENERATING_IMAGES', 'PUBLISHING'].includes(job.status)).length,
    published: jobs.filter((job) => job.status === 'PUBLISHED').length,
    attention: jobs.filter((job) => ['NEEDS_ATTENTION', 'PARTIALLY_PUBLISHED'].includes(job.status)).length
  }), [jobs]);

  async function api(path, options) {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || 'Request failed');
    return data;
  }

  async function load() {
    const [runtimeData, settingsData, jobsData] = await Promise.all([
      api('/api/runtime'),
      api('/api/settings'),
      api('/api/jobs')
    ]);
    setRuntime(runtimeData);
    setSettings({ ...emptySettings, ...settingsData });
    setJobs(jobsData);
  }

  useEffect(() => {
    load().catch((error) => setMessage(error.message));
    const timer = setInterval(() => load().catch(() => null), 8000);
    return () => clearInterval(timer);
  }, []);

  async function saveSettings() {
    setSaving(true);
    setMessage('');
    try {
      const data = await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(settings)
      });
      setSettings({ ...emptySettings, ...data.settings });
      setMessage('Settings saved successfully.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function connectGoogle() {
    try {
      await saveSettings();
      const data = await api('/api/google/auth-url');
      window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function approve(jobId) {
    setPublishing(jobId);
    setMessage('');
    try {
      await api(`/api/jobs/${jobId}/approve`, { method: 'POST' });
      setMessage('Approved. Publishing has started.');
      await load();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPublishing('');
    }
  }

  function updatePlatform(platform) {
    setSettings((current) => ({
      ...current,
      enabledPlatforms: {
        ...current.enabledPlatforms,
        [platform]: !current.enabledPlatforms?.[platform]
      }
    }));
  }

  const webhookUrl = runtime.webhookUrl;

  return (
    <div className="appFrame">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandMark"><Bot size={22} /></div>
          <div>
            <strong>AutoBridge</strong>
            <span>Social publishing</span>
          </div>
        </div>

        <nav className="navList">
          {navigation.map(([key, label, Icon]) => (
            <button
              key={key}
              className={activeView === key ? 'navItem active' : 'navItem'}
              onClick={() => setActiveView(key)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebarCard">
          <div className="pulse"><Radio size={16} /></div>
          <strong>Webhook live</strong>
          <span>{metrics.processing} active workflow{metrics.processing === 1 ? '' : 's'}</span>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p className="kicker">Client Dashboard</p>
            <h1>{viewTitle(activeView)}</h1>
          </div>
          <div className="topActions">
            <button className="ghostButton" onClick={() => load().catch((error) => setMessage(error.message))}>
              <RefreshCw size={17} />
              Refresh
            </button>
            <button className="primary" onClick={() => setActiveView('settings')}>
              <KeyRound size={17} />
              Credentials
            </button>
          </div>
        </header>

        {message && <div className="notice">{message}</div>}

        {activeView === 'overview' && (
          <Overview
            metrics={metrics}
            webhookUrl={webhookUrl}
            jobs={jobs}
            setActiveView={setActiveView}
            setActiveJobId={setActiveJobId}
          />
        )}

        {activeView === 'queue' && (
          <Queue
            jobs={jobs}
            activeJob={activeJob}
            setActiveJobId={setActiveJobId}
            approve={approve}
            publishing={publishing}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            settings={settings}
            setSettings={setSettings}
            updatePlatform={updatePlatform}
            saveSettings={saveSettings}
            connectGoogle={connectGoogle}
            saving={saving}
            runtime={runtime}
          />
        )}

        {activeView === 'webhook' && (
          <WebhookView webhookUrl={webhookUrl} metrics={metrics} jobs={jobs} />
        )}
      </main>
    </div>
  );
}

function viewTitle(view) {
  if (view === 'queue') return 'Approval queue';
  if (view === 'settings') return 'Credential settings';
  if (view === 'webhook') return 'Webhook intake';
  return 'Automation overview';
}

function Overview({ metrics, webhookUrl, jobs, setActiveView, setActiveJobId }) {
  return (
    <div className="viewStack">
      <section className="metricGrid">
        <Metric icon={<FileText size={19} />} label="Total jobs" value={metrics.total} />
        <Metric icon={<CheckCircle2 size={19} />} label="Ready to approve" value={metrics.ready} tone="good" />
        <Metric icon={<Loader2 size={19} />} label="Processing" value={metrics.processing} tone="busy" />
        <Metric icon={<TriangleAlert size={19} />} label="Needs attention" value={metrics.attention} tone="warn" />
      </section>

      <section className="dashboardGrid">
        <Panel title="Current workflow" icon={<Workflow size={18} />}>
          <div className="timeline">
            <FlowStep label="Claude webhook received" done />
            <FlowStep label="Nested content JSON parsed" done />
            <FlowStep label="fal.ai image generated" done={jobs.some((job) => job.images?.length)} />
            <FlowStep label="Client approval required" done={metrics.ready > 0 || metrics.published > 0} />
            <FlowStep label="Upload-Post publishing complete" done={metrics.published > 0} />
          </div>
        </Panel>

        <Panel title="Webhook endpoint" icon={<Radio size={18} />}>
          <div className="webhookBox">
            <span>{webhookUrl}</span>
            <button title="Copy webhook URL" onClick={() => navigator.clipboard.writeText(webhookUrl)}>
              <Clipboard size={18} />
            </button>
          </div>
          <div className="panelFooter">
            <button className="secondary" onClick={() => setActiveView('webhook')}>View details</button>
          </div>
        </Panel>
      </section>

      <Panel title="Recent content" icon={<FileText size={18} />}>
        <div className="table">
          <div className="tableHead">
            <span>Topic</span>
            <span>Status</span>
            <span>Platforms</span>
            <span>Created</span>
          </div>
          {jobs.slice(0, 6).map((job) => (
            <button
              className="tableRow"
              key={job.job_id}
              onClick={() => {
                setActiveJobId(job.job_id);
                setActiveView('queue');
              }}
            >
              <span>{job.topic}</span>
              <b className={`status ${statusTone(job.status)}`}>{job.status}</b>
              <span>{Object.keys(job.posts || {}).join(', ') || 'No posts'}</span>
              <span>{job.created_date || job.created_at}</span>
            </button>
          ))}
          {jobs.length === 0 && <p className="empty">No content has arrived yet.</p>}
        </div>
      </Panel>
    </div>
  );
}

function Queue({ jobs, activeJob, setActiveJobId, approve, publishing }) {
  return (
    <section className="queueLayout">
      <Panel title="Content bundles" icon={<FileText size={18} />}>
        <div className="jobList">
          {jobs.length === 0 && <p className="empty">No content has arrived yet.</p>}
          {jobs.map((job) => (
            <button
              key={job.job_id}
              className={activeJob?.job_id === job.job_id ? 'job active' : 'job'}
              onClick={() => setActiveJobId(job.job_id)}
            >
              <span>
                <strong>{job.topic}</strong>
                <small>{Object.keys(job.posts || {}).join(', ') || job.job_id}</small>
              </span>
              <b className={`status ${statusTone(job.status)}`}>{job.status}</b>
            </button>
          ))}
        </div>
      </Panel>

      <Panel title="Review package" icon={<Image size={18} />}>
        {!activeJob ? (
          <p className="empty">Select a content bundle to review post copy and generated images.</p>
        ) : (
          <div className="preview">
            <div className="previewHead">
              <div>
                <p className="kicker">Job ID {activeJob.job_id}</p>
                <h2>{activeJob.topic}</h2>
                <span>{activeJob.created_date}</span>
              </div>
              <b className={`status ${statusTone(activeJob.status)}`}>{activeJob.status}</b>
            </div>

            <div className="imageStrip">
              {(activeJob.images || []).length === 0 && <span className="imagePlaceholder">Images are preparing</span>}
              {(activeJob.images || []).map((image, index) => (
                <div className="imageCard" key={`${image.url}-${index}`}>
                  {image.url ? <img src={image.url} alt={image.prompt} /> : <span>Queued image</span>}
                </div>
              ))}
            </div>

            <div className="postGrid">
              {Object.entries(activeJob.posts || {}).map(([platform, body]) => (
                <article key={platform} className="postCard">
                  <div className="postCardHead">
                    <h3>{platform.replace('_', ' ')}</h3>
                    <span>{String(body).length} chars</span>
                  </div>
                  <p>{body}</p>
                </article>
              ))}
            </div>

            {activeJob.error && (
              <div className="warning"><TriangleAlert size={17} /> {activeJob.error}</div>
            )}

            <div className="approvalBar">
              <div>
                <strong>Publish after approval</strong>
                <span>Posts are sent to Upload-Post only when this package is ready.</span>
              </div>
              <button
                className="primary"
                disabled={activeJob.status !== 'AWAITING_APPROVAL' || publishing === activeJob.job_id}
                onClick={() => approve(activeJob.job_id)}
              >
                {publishing === activeJob.job_id ? <Loader2 className="spin" size={17} /> : <Send size={17} />}
                Approve and Publish
              </button>
            </div>
          </div>
        )}
      </Panel>
    </section>
  );
}

function SettingsView({ settings, setSettings, updatePlatform, saveSettings, connectGoogle, saving, runtime }) {
  return (
    <div className="settingsLayout">
      <Panel title="API credentials" icon={<KeyRound size={18} />}>
        <div className="fieldGrid">
          <SecretField label="fal.ai API key" value={settings.falApiKey} onChange={(falApiKey) => setSettings({ ...settings, falApiKey })} />
          <SecretField label="Upload-Post API key" value={settings.uploadPostApiKey} onChange={(uploadPostApiKey) => setSettings({ ...settings, uploadPostApiKey })} />
          <TextField label="Upload-Post profile user" value={settings.uploadPostUser} onChange={(uploadPostUser) => setSettings({ ...settings, uploadPostUser })} />
          <TextField label="Facebook Page ID" value={settings.facebookPageId} onChange={(facebookPageId) => setSettings({ ...settings, facebookPageId })} />
          <TextField label="Reddit subreddit" value={settings.redditSubreddit} onChange={(redditSubreddit) => setSettings({ ...settings, redditSubreddit })} />
          <TextField label="WordPress site URL" value={settings.wordpressUrl} onChange={(wordpressUrl) => setSettings({ ...settings, wordpressUrl })} />
        </div>
      </Panel>

      <Panel title="Google Sheets connection" icon={<Sheet size={18} />}>
        <div className="fieldGrid">
          <TextField label="Google client ID" value={settings.googleClientId} onChange={(googleClientId) => setSettings({ ...settings, googleClientId })} />
          <SecretField label="Google client secret" value={settings.googleClientSecret} onChange={(googleClientSecret) => setSettings({ ...settings, googleClientSecret })} />
          <TextField label="Google redirect URI" value={settings.googleRedirectUri} onChange={(googleRedirectUri) => setSettings({ ...settings, googleRedirectUri })} />
          <TextField label="Google Sheet ID" value={settings.googleSheetId} onChange={(googleSheetId) => setSettings({ ...settings, googleSheetId })} />
          <TextField label="Sheet tab name" value={settings.googleSheetTab} onChange={(googleSheetTab) => setSettings({ ...settings, googleSheetTab })} />
        </div>
        <div className="domainHint">
          <span>Current domain callback</span>
          <strong>{runtime.googleRedirectUri}</strong>
          <button
            className="ghostButton compact"
            onClick={() => setSettings({ ...settings, googleRedirectUri: runtime.googleRedirectUri })}
          >
            Use this URL
          </button>
        </div>
        <div className="actions">
          <button className="secondary" onClick={connectGoogle}>
            <Sheet size={17} />
            Connect Google Account
          </button>
        </div>
      </Panel>

      <Panel title="Publishing channels" icon={<ShieldCheck size={18} />}>
        <div className="platformGrid">
          {platformOptions.map(([key, label]) => (
            <button
              className={settings.enabledPlatforms?.[key] ? 'platformToggle active' : 'platformToggle'}
              key={key}
              type="button"
              onClick={() => updatePlatform(key)}
            >
              <span>{label}</span>
              <CheckCircle2 size={18} />
            </button>
          ))}
        </div>
        <div className="actions stickyActions">
          <button className="primary" onClick={saveSettings} disabled={saving}>
            {saving ? <Loader2 className="spin" size={17} /> : <KeyRound size={17} />}
            Save All Settings
          </button>
        </div>
      </Panel>
    </div>
  );
}

function WebhookView({ webhookUrl, metrics, jobs }) {
  return (
    <div className="dashboardGrid">
      <Panel title="Claude webhook URL" icon={<Workflow size={18} />}>
        <div className="webhookBox large">
          <span>{webhookUrl}</span>
          <button title="Copy webhook URL" onClick={() => navigator.clipboard.writeText(webhookUrl)}>
            <Clipboard size={18} />
          </button>
        </div>
        <div className="codeBlock">
          <pre>{`[
  {
    "content (json ) ": "{\\"topic\\":\\"Demo\\",\\"instagram_caption\\":\\"...\\",\\"image_prompts\\":[\\"square image prompt\\"]}"
  }
]`}</pre>
        </div>
      </Panel>

      <Panel title="Intake health" icon={<Radio size={18} />}>
        <div className="healthGrid">
          <Metric label="Received" value={metrics.total} />
          <Metric label="Ready" value={metrics.ready} tone="good" />
          <Metric label="Processing" value={metrics.processing} tone="busy" />
        </div>
        <div className="timeline compact">
          <FlowStep label="Webhook returns immediately" done />
          <FlowStep label="Images run in background" done />
          <FlowStep label="Publishing requires approval" done />
          <FlowStep label="Tracking updates Google Sheets" done={jobs.length > 0} />
        </div>
      </Panel>
    </div>
  );
}

function Metric({ icon, label, value, tone = '' }) {
  return (
    <div className={`metric ${tone}`}>
      <div className="metricIcon">{icon || <CheckCircle2 size={18} />}</div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Panel({ icon, title, children }) {
  return (
    <section className="panel">
      <div className="panelTitle">{icon}<h2>{title}</h2></div>
      {children}
    </section>
  );
}

function TextField({ label, value, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value || ''} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function SecretField({ label, value, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="password" value={value || ''} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function FlowStep({ label, done }) {
  return (
    <div className={done ? 'flowStep done' : 'flowStep'}>
      <CheckCircle2 size={17} />
      <span>{label}</span>
    </div>
  );
}

export default App;
