// Starts the synthetic product harness, waits for READY via stdout events (no polling),
// runs the browser verification, then shuts the product down. Loopback only.
import { spawn } from 'node:child_process';

const MODE = process.env.MODE ?? 'drift';
const ROOT = '/Users/bendandebaba/.qoder-cn/worktrees/issue-167-dispatch-facts';
const product = spawn('node', ['.local/r1-final/product.ts'], {
  cwd: ROOT, env: { ...process.env, MODE, UI_PORT: '4299' }, stdio: ['ignore', 'pipe', 'pipe'],
});
let buf = '';
const info = {};
const ready = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('product READY timeout')), 60000);
  product.stdout.on('data', chunk => {
    buf += chunk.toString();
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx); buf = buf.slice(idx + 1);
      console.log(`[product] ${line}`);
      const m = line.match(/^(PRODUCT_URL|PROJECT_ID|TASK_ID|MODE)=(.*)$/);
      if (m) info[m[1]] = m[2];
      if (line === 'READY') { clearTimeout(timer); resolve(); }
    }
  });
  product.stderr.on('data', c => process.stderr.write(`[product:err] ${c}`));
  product.on('exit', code => reject(new Error(`product exited early: ${code}`)));
});

let exitCode = 1;
try {
  await ready;
  const shots = spawn('node', ['.local/r1-final/shots.mjs'], {
    cwd: ROOT,
    env: { ...process.env, MODE, OUT: '.local/r1-final', PRODUCT_URL: info.PRODUCT_URL, PROJECT_ID: info.PROJECT_ID, TASK_ID: info.TASK_ID },
    stdio: 'inherit',
  });
  exitCode = await new Promise(resolve => shots.on('exit', resolve));
} catch (error) {
  console.error(String(error));
} finally {
  product.kill('SIGTERM');
  setTimeout(() => { try { product.kill('SIGKILL'); } catch {} process.exit(exitCode); }, 3000);
}