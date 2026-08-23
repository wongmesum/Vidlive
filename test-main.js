const { app } = require('electron');
console.log('App loaded:', typeof app);

if (app) {
  app.whenReady().then(() => {
    console.log('App is ready!');
    app.quit();
  });
} else {
  console.error('App is undefined!');
  process.exit(1);
}

// Made with Bob
