require('dotenv').config();

const { createApp } = require('./app');

const port = process.env.PORT || 4100;
const app = createApp();

app.listen(port, () => {
  console.log(`Automation API listening on http://localhost:${port}`);
});

module.exports = app;
