const { google } = require('googleapis');
const { getGoogleToken, getSettings, saveGoogleToken } = require('./storage');

const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

function createOAuthClient(settings) {
  return new google.auth.OAuth2(
    settings.googleClientId,
    settings.googleClientSecret,
    settings.googleRedirectUri
  );
}

async function getAuthenticatedClient() {
  const settings = await getSettings();
  if (!settings.googleClientId || !settings.googleClientSecret) {
    throw new Error('Google client ID and secret are required.');
  }
  const token = await getGoogleToken();
  if (!token) throw new Error('Google Sheets account is not connected.');
  const client = createOAuthClient(settings);
  client.setCredentials(token);
  client.on('tokens', async (tokens) => {
    if (tokens.refresh_token || tokens.access_token) {
      await saveGoogleToken({ ...token, ...tokens });
    }
  });
  return client;
}

async function buildAuthUrl() {
  const settings = await getSettings();
  const client = createOAuthClient(settings);
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES
  });
}

async function exchangeCode(code) {
  const settings = await getSettings();
  const client = createOAuthClient(settings);
  const { tokens } = await client.getToken(code);
  await saveGoogleToken(tokens);
  return tokens;
}

async function appendTrackingRow(job) {
  const settings = await getSettings();
  if (!settings.googleSheetId) return { skipped: true, reason: 'No Google Sheet ID configured.' };
  const auth = await getAuthenticatedClient();
  const sheets = google.sheets({ version: 'v4', auth });
  const range = `${settings.googleSheetTab || 'Automation Log'}!A:L`;
  const platforms = Object.keys(job.posts || {}).join(', ');
  await sheets.spreadsheets.values.append({
    spreadsheetId: settings.googleSheetId,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [[
        job.job_id,
        job.topic || '',
        job.created_date || job.created_at,
        job.status,
        platforms,
        (job.image_prompts || []).join('\n\n'),
        '',
        '',
        '',
        '',
        '',
        new Date().toISOString()
      ]]
    }
  });
  return { skipped: false };
}

async function updateTrackingStatus(job, note = '') {
  const settings = await getSettings();
  if (!settings.googleSheetId) return { skipped: true };
  const auth = await getAuthenticatedClient();
  const sheets = google.sheets({ version: 'v4', auth });
  const range = `${settings.googleSheetTab || 'Automation Log'}!A:L`;
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: settings.googleSheetId,
    range
  });
  const rows = response.data.values || [];
  const rowIndex = rows.findIndex((row) => row[0] === job.job_id);
  if (rowIndex < 0) return { skipped: true, reason: 'Job row not found.' };
  const sheetRow = rowIndex + 1;
  await sheets.spreadsheets.values.update({
    spreadsheetId: settings.googleSheetId,
    range: `${settings.googleSheetTab || 'Automation Log'}!D${sheetRow}:L${sheetRow}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: {
      values: [[
        job.status,
        Object.keys(job.posts || {}).join(', '),
        (job.image_prompts || []).join('\n\n'),
        (job.images || []).map((image) => image.url).join('\n'),
        JSON.stringify(job.publish_results || {}),
        note || job.error || '',
        job.approved_at || '',
        job.published_at || '',
        new Date().toISOString()
      ]]
    }
  });
  return { skipped: false };
}

module.exports = { buildAuthUrl, exchangeCode, appendTrackingRow, updateTrackingStatus };
