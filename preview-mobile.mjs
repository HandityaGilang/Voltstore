// Dedicated local demo; no production database or public tunnel is used.
process.env.PORT=process.env.PORT||'18812';
process.env.VOLTSTORE_MOBILE_PREVIEW='1';
await import('./preview-dummy-2.mjs');
