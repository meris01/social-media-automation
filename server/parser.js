const CONTENT_KEY = 'content (json ) ';
const STRUCTURED_CONTENT_KEYS = [
  'topic',
  'linkedin_post',
  'facebook_post',
  'instagram_caption',
  'reddit_post',
  'gmb_post',
  'wordpress_body',
  'image_prompts'
];

function safeJsonParse(value) {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch (error) {
    return value;
  }
}

function normalizePayload(payload) {
  let normalizedPayload = safeJsonParse(payload);
  if (normalizedPayload?.body) normalizedPayload = safeJsonParse(normalizedPayload.body);

  let envelope = Array.isArray(normalizedPayload) ? normalizedPayload[0] : normalizedPayload;
  if (envelope?.json) envelope = safeJsonParse(envelope.json);
  if (envelope?.data) envelope = safeJsonParse(envelope.data);
  return envelope;
}

function fallbackParsedPayload(payload, warning) {
  const now = new Date().toISOString();
  return {
    source: payload,
    topic: 'Webhook content received',
    created_date: now,
    inbound_status: 'RECEIVED_WITH_PARSE_WARNING',
    image_prompts: [],
    posts: {
      raw: typeof payload === 'string' ? payload.slice(0, 8000) : JSON.stringify(payload || {}).slice(0, 8000)
    },
    parse_warning: warning
  };
}

function parseIncomingPayload(payload) {
  const envelope = normalizePayload(payload);
  if (!envelope || typeof envelope !== 'object') {
    return fallbackParsedPayload(payload, 'Payload did not contain a JSON object.');
  }

  const rawContent =
    envelope[CONTENT_KEY] ??
    envelope['content (json )'] ??
    envelope['content (json)'] ??
    envelope.content ??
    envelope.content_json ??
    envelope.json;

  const looksStructured = STRUCTURED_CONTENT_KEYS.some((key) => Object.prototype.hasOwnProperty.call(envelope, key));
  if (!rawContent && !looksStructured) {
    return fallbackParsedPayload(envelope, `Payload did not include recognizable post fields or "${CONTENT_KEY}".`);
  }

  const extracted = rawContent
    ? safeJsonParse(rawContent)
    : envelope;
  if (!extracted || typeof extracted !== 'object') {
    return fallbackParsedPayload(extracted, 'Parsed content was not a JSON object.');
  }
  const prompts = Array.isArray(extracted.image_prompts)
    ? extracted.image_prompts
    : typeof extracted.image_prompts === 'string'
      ? extracted.image_prompts.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean)
      : [];
  const posts = {
    linkedin: extracted.linkedin_post,
    facebook: extracted.facebook_post,
    instagram: extracted.instagram_caption,
    reddit: extracted.reddit_post,
    google_business: extracted.gmb_post,
    wordpress: extracted.wordpress_body
  };
  Object.keys(posts).forEach((key) => {
    if (!posts[key]) delete posts[key];
  });
  return {
    source: extracted,
    topic: extracted.topic || extracted.title || 'Untitled campaign',
    created_date: extracted.created_date || new Date().toISOString(),
    inbound_status: extracted.status || 'NEW',
    image_prompts: prompts,
    posts
  };
}

module.exports = { parseIncomingPayload };
