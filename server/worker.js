const { generateImage } = require('./fal');
const { postToUploadPost } = require('./publisher');
const { getJob, upsertJob } = require('./storage');
const { updateTrackingStatus } = require('./googleSheets');

async function prepareImages(jobId) {
  const job = await getJob(jobId);
  if (!job) return;
  try {
    const images = [];
    for (const prompt of job.image_prompts || []) {
      images.push(await generateImage(prompt));
      await upsertJob({ ...job, images, status: 'GENERATING_IMAGES' });
    }
    const updated = {
      ...(await getJob(jobId)),
      images,
      status: 'AWAITING_APPROVAL',
      ready_at: new Date().toISOString()
    };
    await upsertJob(updated);
    await updateTrackingStatus(updated, 'Images generated. Waiting for client approval.');
  } catch (error) {
    const failed = { ...(await getJob(jobId)), status: 'NEEDS_ATTENTION', error: error.message };
    await upsertJob(failed);
    await updateTrackingStatus(failed, error.message);
  }
}

async function approveAndPublish(jobId) {
  const job = await getJob(jobId);
  if (!job) throw new Error('Job not found.');
  const approved = {
    ...job,
    status: 'PUBLISHING',
    approved_at: new Date().toISOString()
  };
  await upsertJob(approved);
  await updateTrackingStatus(approved, 'Approved. Publishing started.');
  const publishResults = await postToUploadPost(approved);
  const hasFailures = Object.values(publishResults).some((result) => result && result.success === false && !result.skipped);
  const finished = {
    ...(await getJob(jobId)),
    status: hasFailures ? 'PARTIALLY_PUBLISHED' : 'PUBLISHED',
    publish_results: publishResults,
    published_at: new Date().toISOString()
  };
  await upsertJob(finished);
  await updateTrackingStatus(finished, hasFailures ? 'Published with one or more platform errors.' : 'Published successfully.');
  return finished;
}

module.exports = { prepareImages, approveAndPublish };
