const axios = require('axios');
const { getSettings } = require('./storage');

const FAL_ENDPOINT = 'https://queue.fal.run/fal-ai/nano-banana';

function extractImageUrl(responseData) {
  if (Array.isArray(responseData?.images) && responseData.images[0]?.url) return responseData.images[0].url;
  if (responseData?.image?.url) return responseData.image.url;
  if (typeof responseData?.url === 'string') return responseData.url;
  if (typeof responseData?.response_url === 'string') return responseData.response_url;
  if (typeof responseData?.status_url === 'string') return responseData.status_url;
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateImage(prompt) {
  const settings = await getSettings();
  if (!settings.falApiKey) throw new Error('Fal.ai API key is not configured.');
  const response = await axios.post(
    FAL_ENDPOINT,
    {
      prompt,
      num_images: 1,
      aspect_ratio: '1:1',
      output_format: 'png'
    },
    {
      headers: {
        Authorization: `Key ${settings.falApiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 120000
    }
  );
  let data = response.data;
  if (!extractImageUrl(data) && data?.response_url) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      await sleep(3000);
      const result = await axios.get(data.response_url, {
        headers: { Authorization: `Key ${settings.falApiKey}` },
        timeout: 30000,
        validateStatus: (status) => status < 500
      });
      if (result.status === 200 && extractImageUrl(result.data)) {
        data = result.data;
        break;
      }
    }
  }
  return {
    prompt,
    url: extractImageUrl(data),
    raw: data
  };
}

module.exports = { generateImage };
