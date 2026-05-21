const CONTENT_KEY = 'content (json ) ';

function parseIncomingPayload(payload) {
  if (!Array.isArray(payload) || !payload[0] || typeof payload[0] !== 'object') {
    throw new Error('Webhook payload must be an array with a content object at index 0.');
  }
  const rawContent = payload[0][CONTENT_KEY] ?? payload[0].content ?? payload[0].content_json;
  if (typeof rawContent !== 'string') {
    throw new Error(`Webhook payload is missing the string field "${CONTENT_KEY}".`);
  }
  const extracted = JSON.parse(rawContent);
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
