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

function parseIncomingPayload(payload) {
  let normalizedPayload = payload;
  if (typeof normalizedPayload === 'string') {
    normalizedPayload = JSON.parse(normalizedPayload);
  }
  if (normalizedPayload?.body) normalizedPayload = normalizedPayload.body;

  const envelope = Array.isArray(normalizedPayload) ? normalizedPayload[0] : normalizedPayload;
  if (!envelope || typeof envelope !== 'object') {
    throw new Error('Webhook payload must contain a content object.');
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
    throw new Error(`Webhook payload is missing recognizable content. Send direct JSON with "topic"/post fields, or use "${CONTENT_KEY}".`);
  }

  const extracted = rawContent
    ? (typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent)
    : envelope;
  if (!extracted || typeof extracted !== 'object') {
    throw new Error('Parsed webhook content must be a JSON object.');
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
