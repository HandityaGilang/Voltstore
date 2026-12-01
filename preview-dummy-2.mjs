// Separate demo database is created by preview-dummy; production is never seeded.
process.env.PORT=process.env.PORT||'18811';
process.env.VOLTSTORE_UI='simple';
await import('./preview-dummy.mjs');
