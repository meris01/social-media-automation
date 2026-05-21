const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { parseIncomingPayload } = require('./parser');
const { getSettings, saveSettings, getJobs, getJob, upsertJob } = require('./storage');
const { buildAuthUrl, exchangeCode, appendTrackingRow, updateTrackingStatus } = require('./googleSheets');
const { prepareImages, approveAndPublish } = require('./worker');

function createApp() {
  const app = express();

  function captureRawBody(req, res, buffer) {
    if (buffer?.length) req.rawBody = buffer.toString('utf8');
  }

  function getPublicBaseUrl(req) {
    if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, '');
    const host = req.get('x-forwarded-host') || req.get('host');
    const protocol = req.get('x-forwarded-proto') || req.protocol || 'http';
    return `${protocol}://${host}`.replace(/\/$/, '');
  }

  function publicSettings(settings) {
    return {
      ...settings,
      falApiKey: settings.falApiKey ? '********' : '',
      uploadPostApiKey: settings.uploadPostApiKey ? '********' : '',
      googleClientSecret: settings.googleClientSecret ? '********' : ''
    };
  }

  function createJobFromPayload(payload, parseError) {
    const parsed = parseIncomingPayload(payload);
    const now = new Date().toISOString();
    return {
      job_id: `job_${uuidv4()}`,
      status: parseError || parsed.parse_warning ? 'NEEDS_REVIEW' : 'PROCESSING',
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

  async function processWebhookJob(job) {
    try {
      await upsertJob(job);
      await appendTrackingRow(job).catch(async (error) => {
        await upsertJob({ ...job, status: 'NEEDS_ATTENTION', error: error.message });
      });
      if (job.status === 'PROCESSING') {
        await prepareImages(job.job_id);
      }
    } catch (error) {
      console.error('Webhook background processing failed:', error);
      await upsertJob({ ...job, status: 'NEEDS_ATTENTION', error: error.message }).catch(() => null);
    }
  }

  app.use(cors());
  app.use(express.json({
    limit: '10mb',
    type: ['application/json', 'application/*+json'],
    verify: captureRawBody
  }));
  app.use(express.text({
    limit: '10mb',
    type: ['text/*', 'application/x-www-form-urlencoded'],
    verify: captureRawBody
  }));

  const distPath = path.join(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
  }

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  app.get('/api/runtime', (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    res.json({
      baseUrl,
      webhookUrl: `${baseUrl}/api/webhook/content`,
      googleRedirectUri: `${baseUrl}/api/google/callback`
    });
  });

  app.get('/api/settings', async (req, res, next) => {
    try {
      const settings = await getSettings();
      res.json(publicSettings(settings));
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/settings', async (req, res, next) => {
    try {
      const current = await getSettings();
      const nextSettings = { ...req.body };
      if (nextSettings.falApiKey === '********') nextSettings.falApiKey = current.falApiKey;
      if (nextSettings.uploadPostApiKey === '********') nextSettings.uploadPostApiKey = current.uploadPostApiKey;
      if (nextSettings.googleClientSecret === '********') nextSettings.googleClientSecret = current.googleClientSecret;
      const saved = await saveSettings(nextSettings);
      res.json({ success: true, settings: publicSettings(saved) });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/google/auth-url', async (req, res, next) => {
    try {
      res.json({ url: await buildAuthUrl() });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/google/callback', async (req, res, next) => {
    try {
      if (!req.query.code) throw new Error('Google callback is missing code.');
      await exchangeCode(req.query.code);
      res.send('<h1>Google Sheets connected</h1><p>You can close this tab and return to the dashboard.</p>');
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/google/exchange', async (req, res, next) => {
    try {
      await exchangeCode(req.body.code);
      res.json({ success: true });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/jobs', async (req, res, next) => {
    try {
      res.json(await getJobs());
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/jobs/:jobId', async (req, res, next) => {
    try {
      const job = await getJob(req.params.jobId);
      if (!job) return res.status(404).json({ success: false, message: 'Job not found.' });
      res.json(job);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/jobs/:jobId/approve', async (req, res, next) => {
    try {
      res.json({ success: true, job: await approveAndPublish(req.params.jobId) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/webhook/content', (req, res) => {
    const job = createJobFromPayload(req.body ?? req.rawBody ?? {}, '');
    res.status(200).json({
      success: true,
      job_id: job.job_id,
      status: job.status,
      accepted: true
    });
    setImmediate(() => processWebhookJob(job));
  });

  if (fs.existsSync(distPath)) {
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((error, req, res, next) => {
    console.error(error);
    if (req.path === '/api/webhook/content') {
      const job = createJobFromPayload(req.rawBody || {}, error.message);
      res.status(200).json({
        success: true,
        job_id: job.job_id,
        status: job.status,
        accepted: true,
        warning: error.message
      });
      setImmediate(() => processWebhookJob(job));
      return;
    }
    res.status(400).json({ success: false, message: error.message });
  });

  return app;
}

module.exports = { createApp };
