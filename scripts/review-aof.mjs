import {execFile, spawnSync} from 'node:child_process';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import {createReadStream, existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {dirname, extname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const home = dirname(fileURLToPath(import.meta.url));
const root = resolve(home, '..');
const web = join(root, 'web');
const packaged = join(home, 'review-bundle');
const dashboard = '/tests/design-review/index.html';
const host = '127.0.0.1';
const preferredPort = 5191;
const log = (message) => console.log('[AoF Review] ' + message);

const isolation = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
  + "img-src 'self' data:; font-src 'self' data:; connect-src 'none'; frame-src 'self'; "
  + "frame-ancestors 'self'; base-uri 'none'; form-action 'none'; object-src 'none'";
const types = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.webp':'image/webp',
  '.woff':'font/woff', '.woff2':'font/woff2', '.ico':'image/x-icon',
};

function git(...args) {
  const result = spawnSync('git', ['-C', root, ...args], {encoding:'utf8', windowsHide:true});
  if (result.status !== 0) throw new Error('Git could not identify this checkout. Launch from a Git worktree or use the packaged review.');
  return result.stdout.trim();
}

async function buildBundle(output) {
  const version = {
    revision:git('rev-parse', 'HEAD'),
    worktree:git('status', '--porcelain', '--untracked-files=normal') ? 'local changes present' : 'clean checkout',
  };
  log('Review revision ' + version.revision + ' (' + version.worktree + ')');
  const vite = join(web, 'node_modules', 'vite', 'dist', 'node', 'index.js');
  const react = join(web, 'node_modules', '@vitejs', 'plugin-react', 'package.json');
  if (!existsSync(vite) || !existsSync(react)) {
    log('Installing pinned web dependencies in this checkout. The npm registry may be needed on the first launch.');
    const args = ['ci', '--include=dev', '--prefer-offline', '--no-audit', '--no-fund'];
    const command = process.platform === 'win32' ? process.env.ComSpec || 'cmd.exe' : 'npm';
    const result = spawnSync(command, process.platform === 'win32' ? ['/d', '/c', 'npm.cmd', ...args] : args,
      {cwd:web, stdio:'inherit', windowsHide:true});
    if (result.status !== 0 || !existsSync(vite) || !existsSync(react)) {
      throw new Error('Web dependencies could not be installed. Check Node/npm and registry access, or use the packaged review.');
    }
  }
  log('Building fictional previews. Local and hosted environment files are excluded.');
  const {build} = await import(pathToFileURL(vite).href);
  await build({
    root:web,
    logLevel:'warn',
    clearScreen:false,
    configFile:join(web, 'vite.design-review.config.ts'),
    build:{outDir:output, emptyOutDir:false},
  });
  const page = join(output, dashboard.slice(1));
  const html = await readFile(page, 'utf8');
  await writeFile(page, html.replace('Unpackaged preview', version.revision)
    .replace('id="review-worktree"></span>', 'id="review-worktree">' + version.worktree + '</span>'));
  await writeFile(join(output, 'review-revision.json'), JSON.stringify(version) + '\n');
  return version;
}

async function staticFiles(directory) {
  const entries = new Map();
  async function walk(path) {
    for (const entry of await readdir(path, {withFileTypes:true})) {
      const file = join(path, entry.name);
      if (entry.isDirectory()) await walk(file);
      if (entry.isFile()) entries.set('/' + relative(directory, file).split(sep).join('/'), file);
    }
  }
  await walk(directory);
  return entries;
}

function listen(server, port) {
  return new Promise((resolveListen, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen({host, port}, () => {
      server.off('error', onError);
      resolveListen(server.address().port);
    });
  });
}

function openBrowser(url) {
  if (process.platform !== 'win32') {
    log('Automatic browser opening is available on Windows. Open the URL above.');
    return;
  }
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', "Start-Process '" + url + "'"],
    {windowsHide:true}, (error) => {
      if (error) log('The default browser could not be opened. Copy the URL printed above.');
    });
}

async function serve(directory, shouldOpen) {
  const files = await staticFiles(directory);
  if (!files.has(dashboard)) throw new Error('The review dashboard was not built. Extract the complete package or rerun the launcher.');
  let port;
  let showedDashboard = false;
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', isolation);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.host !== host + ':' + port || !['GET','HEAD'].includes(req.method)) {
      res.writeHead(403).end('Local review requests only.');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://' + host).pathname);
    } catch {
      res.writeHead(400).end('Invalid request.');
      return;
    }
    const key = pathname === '/' ? dashboard : pathname;
    const file = files.get(key);
    if (!file) {
      res.writeHead(404).end('This file is not part of the local review.');
      return;
    }
    try {
      res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
      res.setHeader('Content-Length', (await stat(file)).size);
      if (req.method === 'HEAD') res.end();
      else createReadStream(file).on('error', () => res.destroy()).pipe(res);
      if (key === dashboard && req.method === 'GET' && !showedDashboard) {
        showedDashboard = true;
        log('The browser requested the review dashboard.');
      }
    } catch {
      res.writeHead(500).end('This review file could not be read.');
    }
  });
  try {
    port = await listen(server, preferredPort);
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    log('Port ' + preferredPort + ' is occupied. Leaving it alone and asking Windows for a free port.');
    port = await listen(server, 0);
  }
  const url = 'http://' + host + ':' + port + '/';
  log('Preview ready at ' + url);
  log('Keep this window open while reviewing. Press Ctrl+C to stop.');
  if (shouldOpen) openBrowser(url);
  await new Promise((closed) => {
    const stop = () => server.close(closed);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
  });
}

async function main() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Node.js 22 or later is required.');
  const args = process.argv.slice(2);
  if (args[0] === '--package' && args.length === 2) {
    const destination = resolve(args[1]);
    await mkdir(destination, {recursive:false});
    await buildBundle(join(destination, 'review-bundle'));
    await copyFile(join(home, 'review-aof.cmd'), join(destination, 'review-aof.cmd'));
    await copyFile(join(home, 'review-aof.mjs'), join(destination, 'review-aof.mjs'));
    log('Offline package ready in ' + destination + '. Launch review-aof.cmd.');
    return;
  }
  if (args.length && (args.length !== 1 || args[0] !== '--no-open')) {
    throw new Error('Use review-aof.cmd, or node review-aof.mjs --package <new directory>.');
  }
  const shouldOpen = !args.includes('--no-open');
  if (existsSync(join(packaged, 'review-revision.json'))) {
    const version = JSON.parse(await readFile(join(packaged, 'review-revision.json'), 'utf8'));
    log('Packaged review revision ' + version.revision + ' (' + version.worktree + ')');
    await serve(packaged, shouldOpen);
    return;
  }
  const temporary = await mkdtemp(join(tmpdir(), 'aof-review-'));
  try {
    await buildBundle(temporary);
    await serve(temporary, shouldOpen);
  } finally {
    await rm(temporary, {recursive:true, force:true});
  }
}

main().catch((error) => {
  console.error('[AoF Review] ' + error.message);
  process.exitCode = 1;
});
