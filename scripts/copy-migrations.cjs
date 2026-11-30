#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'server', 'migrations');
const dst = path.join(__dirname, '..', 'server', 'dist', 'migrations');

try {
  if (!fs.existsSync(dst)) {
    fs.mkdirSync(dst, { recursive: true });
  }
  
  const files = fs.readdirSync(src);
  files.forEach(file => {
    const srcFile = path.join(src, file);
    const dstFile = path.join(dst, file);
    fs.copyFileSync(srcFile, dstFile);
  });
  
  console.log(`✓ Copied ${files.length} migration files`);
} catch (e) {
  console.error('Failed to copy migrations:', e.message);
}
