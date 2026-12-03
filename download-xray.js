// 建置期下載 xray（僅 Node 內建模組；跟隨跳轉；驗大小 >30 MB；chmod 755）。
const fs = require('fs');
const https = require('https');
const path = require('path');

const URL = 'https://github.com/fjssmsyxx-design/eurobase-xray/releases/download/xray-v26.10.31/xray';
const DEST = path.join(__dirname, 'xray');

function download(url) {
  return new Promise((resolve, reject) => {
    const get = (u) => {
      https.get(u, { headers: { 'User-Agent': 'novadeploy-xray/1.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return get(res.headers.location);
        if (res.statusCode !== 200) return reject(new Error('download HTTP ' + res.statusCode));
        const out = fs.createWriteStream(DEST);
        res.pipe(out);
        out.on('finish', () => out.close(resolve));
        out.on('error', reject);
      }).on('error', reject);
    };
    get(url);
  });
}

(async () => {
  if (fs.existsSync(DEST) && fs.statSync(DEST).size > 30000000) {
    console.log('xray already present, bytes=' + fs.statSync(DEST).size + ', skip download');
    return;
  }
  console.log('downloading xray from release...');
  await download(URL);
  fs.chmodSync(DEST, 0o755);
  const size = fs.statSync(DEST).size;
  console.log('downloaded xray, bytes=' + size);
  if (size < 30000000) throw new Error('xray binary too small');
  console.log('xray ready');
})().catch((e) => { console.error(e); process.exit(1); });
