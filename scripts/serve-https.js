import https from 'https';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import selfsigned from 'selfsigned';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Generate self-signed certificate on the fly
console.log('Generating self-signed SSL certificate...');
const attrs = [{ name: 'commonName', value: '10.6.1.198' }];
const pems = selfsigned.generate(attrs, { days: 365 });

const options = {
  key: pems.private,
  cert: pems.cert
};

const PORT = 3000;
const PUBLIC_DIR = path.resolve(__dirname, '../');

https.createServer(options, (req, res) => {
  // Simple static file server
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') {
    urlPath = '/index.html';
  }
  
  const filePath = path.join(PUBLIC_DIR, urlPath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    // Basic MIME type handling
    const ext = path.extname(filePath).toLowerCase();
    let contentType = 'text/html';
    if (ext === '.js') contentType = 'application/javascript';
    else if (ext === '.css') contentType = 'text/css';
    else if (ext === '.json') contentType = 'application/json';
    else if (ext === '.png') contentType = 'image/png';
    else if (ext === '.jpg') contentType = 'image/jpeg';
    else if (ext === '.ico') contentType = 'image/x-icon';

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}).listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Secure HTTPS Server running on:`);
  console.log(`- Local:   https://localhost:${PORT}/examples/index.html`);
  console.log(`- Network: https://10.6.1.198:${PORT}/examples/index.html\n`);
  console.log(`⚠️  Since this uses a self-signed certificate:`);
  console.log(`   Your phone's browser will warn you. Click "Advanced" -> "Proceed anyway".`);
});
