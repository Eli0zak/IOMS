const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js');
const dest = path.join(__dirname, 'public', 'js', 'lib', 'xlsx.full.min.js');

try {
    fs.copyFileSync(src, dest);
    console.log('File copied successfully!');
} catch (err) {
    console.error('Error copying file:', err);
}
