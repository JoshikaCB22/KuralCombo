#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const distPath = path.join(__dirname, '..', 'server', 'dist');
try {
  if (fs.existsSync(distPath)) {
    fs.rmSync(distPath, { recursive: true, force: true });
    console.log('✓ Cleaned server/dist');
  }
} catch (e) {
  console.log('Note: dist not cleaned:', e.message);
}
