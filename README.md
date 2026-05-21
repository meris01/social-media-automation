# Social Automation Bridge

Node.js/Express middleware that receives Claude content webhooks, prepares fal.ai Nano-Banana images, waits for client approval, publishes through Upload-Post, and tracks status in Google Sheets.

## Run Locally

```bash
npm install
npm run build
npm start
```

Open `http://localhost:4100`.

For separate API and Vite dev servers:

```bash
npm run dev
```

Dashboard: `http://127.0.0.1:5173`  
API: `http://localhost:4100`

## Client Setup

1. Add the fal.ai API key.
2. Add the Upload-Post API key and Upload-Post profile user.
3. Add Google OAuth client ID, client secret, Sheet ID, and tab name.
4. Save settings, then connect Google Sheets.
5. Copy the webhook URL into the Claude automation.

Stored local files are written to `data/settings.json`, `data/google-token.json`, and `data/jobs.json`. These files are ignored by git.

## Webhook

`POST /api/webhook/content`

Expected payload:

```json
[
  {
    "content (json ) ": "{\"topic\":\"Demo\",\"created_date\":\"2026-05-21\",\"status\":\"draft\",\"facebook_post\":\"Facebook copy\",\"instagram_caption\":\"Instagram copy\",\"reddit_post\":\"Reddit copy\",\"gmb_post\":\"Google Business copy\",\"wordpress_body\":\"WordPress body\",\"image_prompts\":[\"Clean square product image\"]}"
  }
]
```

Response:

```json
{
  "success": true,
  "job_id": "job_..."
}
```

The webhook returns immediately. Image preparation and Google Sheets updates continue in the background. Publishing only starts after the client clicks `Approve and Publish`.

## Google Sheet Columns

The app appends and updates these columns:

`job_id`, `topic`, `created_date`, `status`, `platforms`, `image_prompts`, `image_urls`, `publish_results`, `note`, `approved_at`, `published_at`, `updated_at`

## Notes

Upload-Post photo publishing is used for Instagram and Facebook when generated image URLs are available. Reddit and Google Business use text publishing. WordPress content is prepared for review but direct WordPress publishing is intentionally left disabled until a WordPress REST credential flow is added.
