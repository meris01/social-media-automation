const { parseIncomingPayload } = require('../server/parser');
const { getSettings, saveSettings, getJobs, getJob, upsertJob } = require('../server/storage');

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function getPublicBaseUrl(req) {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  return `${protocol}://${host}`.replace(/\/$/, '');
}

function readBody(req) {
  return new Promise((resolve) => {
    if (req.body !== undefined) {
      resolve(req.body);
      return;
    }
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('application/json')) {
        try {
          resolve(JSON.parse(body || '{}'));
        } catch (error) {
          resolve(body);
        }
        return;
      }
      resolve(body);
    });
    req.on('error', () => resolve({}));
  });
}

function publicSettings(settings) {
  return {
    ...settings,
    falApiKey: settings.falApiKey ? '********' : '',
    uploadPostApiKey: settings.uploadPostApiKey ? '********' : '',
    googleClientSecret: settings.googleClientSecret ? '********' : ''
  };
}

function createWebhookJob(payload, parseError = '') {
  const parsed = parseIncomingPayload(payload);
  const now = new Date().toISOString();
  return {
    job_id: `job_${createId()}`,
    status: parseError || parsed.parse_warning ? 'NEEDS_REVIEW' : 'AWAITING_APPROVAL',
    topic: parsed.topic,
    created_date: parsed.created_date,
    inbound_status: parsed.inbound_status,
    posts: parsed.posts,
    image_prompts: parsed.image_prompts,
    images: [],
    publish_results: {},
    raw: parsed.source,
    error: parseError || parsed.parse_warning || '',
    created_at: now,
    updated_at: now
  };
}

module.exports = async function handler(req, res) {
  try {
    const url = new URL(req.url, getPublicBaseUrl(req));
    const path = url.pathname;

    if (req.method === 'GET' && path === '/api/health') {
      sendJson(res, 200, { ok: true, time: new Date().toISOString(), runtime: 'vercel' });
      return;
    }

    if (req.method === 'GET' && path === '/api/runtime') {
      const baseUrl = getPublicBaseUrl(req);
      sendJson(res, 200, {
        baseUrl,
        webhookUrl: `${baseUrl}/api/webhook/content`,
        googleRedirectUri: `${baseUrl}/api/google/callback`
      });
      return;
    }

    if (req.method === 'GET' && path === '/api/settings') {
      sendJson(res, 200, publicSettings(await getSettings()));
      return;
    }

    if (req.method === 'PUT' && path === '/api/settings') {
      const body = await readBody(req);
      const current = await getSettings();
      const nextSettings = { ...(typeof body === 'object' ? body : {}) };
      if (nextSettings.falApiKey === '********') nextSettings.falApiKey = current.falApiKey;
      if (nextSettings.uploadPostApiKey === '********') nextSettings.uploadPostApiKey = current.uploadPostApiKey;
      if (nextSettings.googleClientSecret === '********') nextSettings.googleClientSecret = current.googleClientSecret;
      const saved = await saveSettings(nextSettings);
      sendJson(res, 200, { success: true, settings: publicSettings(saved) });
      return;
    }

    if (req.method === 'GET' && path === '/api/jobs') {
      sendJson(res, 200, await getJobs());
      return;
    }

    if (req.method === 'GET' && path.startsWith('/api/jobs/')) {
      const jobId = decodeURIComponent(path.replace('/api/jobs/', ''));
      const job = await getJob(jobId);
      sendJson(res, job ? 200 : 404, job || { success: false, message: 'Job not found.' });
      return;
    }

    if (req.method === 'POST' && path === '/api/webhook/content') {
      const body = await readBody(req);
      const job = createWebhookJob(body);
      upsertJob(job).catch((error) => console.error('Unable to persist webhook job:', error));
      sendJson(res, 200, {
        success: true,
        job_id: job.job_id,
        status: job.status,
        accepted: true
      });
      return;
    }

    sendJson(res, 404, { success: false, message: 'API route not found.' });
  } catch (error) {
    console.error(error);
    if (req.url?.includes('/api/webhook/content')) {
      const job = createWebhookJob({}, error.message);
      sendJson(res, 200, {
        success: true,
        job_id: job.job_id,
        status: job.status,
        accepted: true,
        warning: error.message
      });
      return;
    }
    sendJson(res, 500, { success: false, message: error.message });
  }
};
