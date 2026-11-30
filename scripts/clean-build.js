import { rmSync } from 'fs';
import { join } from 'path';

const distPath = join(process.cwd(), 'server', 'dist');
try {
  rmSync(distPath, { recursive: true, force: true });
  console.log('Cleaned server/dist');
} catch (e) {
  console.log('No dist to clean');
}
