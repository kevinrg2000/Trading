import { startApp } from './app';

startApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
