const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'node_modules', 'freeport-async', 'index.js');

if (!fs.existsSync(file)) {
  process.exit(0);
}

const source = fs.readFileSync(file, 'utf8');

if (source.includes('function listenOptions(port, hostname)')) {
  process.exit(0);
}

const patched = source
  .replace(
    '    server.listen({ port: port, host: hostname }, function(err) {',
    `    if (port > 65535) {
      setTimeout(() => fulfill(false), 0);
      return;
    }

    server.listen(listenOptions(port, hostname), function(err) {`,
  )
  .replace(
    'async function availableAsync(port, options = {}) {',
    `function listenOptions(port, hostname) {
  return hostname == null ? { port } : { port, host: hostname };
}

async function availableAsync(port, options = {}) {`,
  );

fs.writeFileSync(file, patched);
console.log('Patched freeport-async for modern Node port checks.');
