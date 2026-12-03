// NovaDeploy 前置層：固定監聽 0.0.0.0:3000（文件慣例，不讀 $PORT）。
// GET / -> 200；WSPATH 的 WebSocket Upgrade 轉發至 127.0.0.1:10000（xray）；其餘 404。
// UUID/WSPATH 來源：環境變數優先，否則容器內 local.env（永不提交）。
const fs = require('fs');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3000;
const XRAY_PORT = 10000;
const XRAY_URL = 'https://github.com/fjssmsyxx-design/eurobase-xray/releases/download/xray-v26.10.31/xray';

function loadEnv() {
  const env = {};
  const localEnv = path.join(__dirname, 'local.env');
  if (fs.existsSync(localEnv)) {
    for (const line of fs.readFileSync(localEnv, 'utf8').split('\n')) {
      const m = line.trim().match(/^([A-Z_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].trim();
    }
  }
  return {
    UUID: process.env.UUID || env.UUID,
    WSPATH: process.env.WSPATH || env.WSPATH,
  };
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const get = (u) => {
      https.get(u, { headers: { 'User-Agent': 'novadeploy-xray/1.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return get(res.headers.location);
        if (res.statusCode !== 200) return reject(new Error('download HTTP ' + res.statusCode));
        const out = fs.createWriteStream(dest);
        res.pipe(out);
        out.on('finish', () => out.close(resolve));
        out.on('error', reject);
      }).on('error', reject);
    };
    get(url);
  });
}

async function ensureXray() {
  const bin = path.join(__dirname, 'xray');
  if (fs.existsSync(bin) && fs.statSync(bin).size > 30000000) {
    console.log('xray already present, bytes=' + fs.statSync(bin).size + ', skip download');
    return;
  }
  console.log('downloading xray from release...');
  await download(XRAY_URL, bin);
  fs.chmodSync(bin, 0o755);
  console.log('downloaded xray, bytes=' + fs.statSync(bin).size);
  if (fs.statSync(bin).size < 30000000) throw new Error('xray binary too small');
}

async function main() {
  const { UUID, WSPATH } = loadEnv();
  if (!UUID || !WSPATH) {
    console.error('UUID/WSPATH not set (env vars or local.env)');
    process.exit(1);
  }
  await ensureXray();
  const template = fs.readFileSync(path.join(__dirname, 'config.json.template'), 'utf8');
  const config = template.replaceAll('${UUID}', UUID).replaceAll('${WSPATH}', WSPATH);
  fs.writeFileSync(path.join(__dirname, 'config.json'), config);
  console.log('config.json written, xray internal port=' + XRAY_PORT);

  const xray = spawn(path.join(__dirname, 'xray'), ['run', '-c', 'config.json'], { stdio: 'inherit' });
  xray.on('exit', (code) => {
    console.error('xray exited with code ' + code);
    process.exit(1);
  });

  const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
    }
  });

  server.on('upgrade', (req, socket, head) => {
    let pathOnly = req.url || '';
    try { pathOnly = new URL(req.url, 'http://127.0.0.1').pathname; } catch (e) { /* keep raw */ }
    if (pathOnly !== WSPATH) { socket.destroy(); return; }
    const net = require('net');
    const upstream = net.connect(XRAY_PORT, '127.0.0.1', () => {
      upstream.write('GET ' + req.url + ' HTTP/1.1\r\nHost: 127.0.0.1:' + XRAY_PORT + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ' + (req.headers['sec-websocket-key'] || '') + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
      if (head && head.length) upstream.write(head);
      socket.pipe(upstream);
      upstream.pipe(socket);
    });
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log('front listening on 0.0.0.0:' + PORT);
  });
}

main().catch((e) => { console.error(e); process.exit(1); });
