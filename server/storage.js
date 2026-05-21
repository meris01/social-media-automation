const fs = require('fs/promises');
const os = require('os');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || (
  process.env.VERCEL
    ? path.join(os.tmpdir(), 'social-media-automation')
    : path.join(process.cwd(), 'data')
);
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const JOBS_PATH = path.join(DATA_DIR, 'jobs.json');
const TOKENS_PATH = path.join(DATA_DIR, 'google-token.json');

const DEFAULT_SETTINGS = {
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

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

async function readJson(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function writeJson(filePath, value) {
  await ensureDataDir();
  await fs.writeFile(filePath, JSON.stringify(value, null, 2));
}

async function getSettings() {
  return {
    ...DEFAULT_SETTINGS,
    falApiKey: process.env.FAL_API_KEY || DEFAULT_SETTINGS.falApiKey,
    uploadPostApiKey: process.env.UPLOAD_POST_API_KEY || DEFAULT_SETTINGS.uploadPostApiKey,
    uploadPostUser: process.env.UPLOAD_POST_USER || DEFAULT_SETTINGS.uploadPostUser,
    googleClientId: process.env.GOOGLE_CLIENT_ID || DEFAULT_SETTINGS.googleClientId,
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || DEFAULT_SETTINGS.googleClientSecret,
    googleSheetId: process.env.GOOGLE_SHEET_ID || DEFAULT_SETTINGS.googleSheetId,
    googleSheetTab: process.env.GOOGLE_SHEET_TAB || DEFAULT_SETTINGS.googleSheetTab,
    redditSubreddit: process.env.REDDIT_SUBREDDIT || DEFAULT_SETTINGS.redditSubreddit,
    facebookPageId: process.env.FACEBOOK_PAGE_ID || DEFAULT_SETTINGS.facebookPageId,
    wordpressUrl: process.env.WORDPRESS_URL || DEFAULT_SETTINGS.wordpressUrl,
    ...(await readJson(SETTINGS_PATH, {}))
  };
}

async function saveSettings(nextSettings) {
  const merged = { ...(await getSettings()), ...nextSettings };
  await writeJson(SETTINGS_PATH, merged);
  return merged;
}

async function getJobs() {
  return readJson(JOBS_PATH, []);
}

async function saveJobs(jobs) {
  await writeJson(JOBS_PATH, jobs);
}

async function upsertJob(job) {
  const jobs = await getJobs();
  const index = jobs.findIndex((item) => item.job_id === job.job_id);
  if (index === -1) jobs.unshift(job);
  else jobs[index] = { ...jobs[index], ...job, updated_at: new Date().toISOString() };
  await saveJobs(jobs);
  return index === -1 ? job : jobs[index];
}

async function getJob(jobId) {
  const jobs = await getJobs();
  return jobs.find((job) => job.job_id === jobId);
}

async function getGoogleToken() {
  return readJson(TOKENS_PATH, null);
}

async function saveGoogleToken(token) {
  await writeJson(TOKENS_PATH, token);
}

module.exports = {
  getSettings,
  saveSettings,
  getJobs,
  upsertJob,
  getJob,
  getGoogleToken,
  saveGoogleToken
};
