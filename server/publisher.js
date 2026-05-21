const axios = require('axios');
const FormData = require('form-data');
const { getSettings } = require('./storage');

const UPLOAD_POST_BASE = 'https://api.upload-post.com/api';

const SUPPORTED_UPLOAD_POST_PLATFORMS = new Set([
  'instagram',
  'facebook',
  'reddit',
  'google_business',
  'linkedin'
]);

function appendArray(form, key, values) {
  values.forEach((value) => form.append(`${key}[]`, value));
}

async function postToUploadPost(job) {
  const settings = await getSettings();
  if (!settings.uploadPostApiKey) throw new Error('Upload-Post API key is not configured.');
  if (!settings.uploadPostUser) throw new Error('Upload-Post profile user is not configured.');

  const results = {};
  const headers = { Authorization: `Apikey ${settings.uploadPostApiKey}` };
  const enabled = settings.enabledPlatforms || {};
  const imageUrls = (job.images || []).map((image) => image.url).filter(Boolean);

  for (const [platform, content] of Object.entries(job.posts || {})) {
    if (!content || enabled[platform] === false || !SUPPORTED_UPLOAD_POST_PLATFORMS.has(platform)) continue;
    const hasPhotos = imageUrls.length > 0 && platform !== 'reddit' && platform !== 'google_business';
    const form = new FormData();
    form.append('user', settings.uploadPostUser);
    form.append('platform[]', platform);
    form.append('title', String(content).slice(0, 2800));
    form.append('description', String(content));
    form.append('async_upload', 'true');
    form.append('request_id', `${job.job_id}-${platform}`);

    if (platform === 'facebook' && settings.facebookPageId) form.append('facebook_page_id', settings.facebookPageId);
    if (platform === 'reddit' && settings.redditSubreddit) form.append('subreddit', settings.redditSubreddit);
    if (hasPhotos) appendArray(form, 'photos', imageUrls);

    const endpoint = hasPhotos ? `${UPLOAD_POST_BASE}/upload_photos` : `${UPLOAD_POST_BASE}/upload_text`;
    try {
      const response = await axios.post(endpoint, form, {
        headers: { ...headers, ...form.getHeaders() },
        timeout: 120000
      });
      results[platform] = { success: true, endpoint, data: response.data };
    } catch (error) {
      results[platform] = {
        success: false,
        endpoint,
        error: error.response?.data || error.message
      };
    }
  }

  if (job.posts?.wordpress && enabled.wordpress !== false) {
    results.wordpress = {
      success: false,
      skipped: true,
      message: 'WordPress content is prepared for review. Add a WordPress REST credential workflow before enabling direct publish.'
    };
  }

  return results;
}

module.exports = { postToUploadPost };
