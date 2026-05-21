const CONTENT_KEY = 'content (json ) ';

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

  if (!rawContent) {
    throw new Error(`Webhook payload is missing the content field. Expected "${CONTENT_KEY}" or "content".`);
  }

  const extracted = typeof rawContent === 'string' ? JSON.parse(rawContent) : rawContent;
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
