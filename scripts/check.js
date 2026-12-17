const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const srcDir = path.join(__dirname, '..', 'src');
const rel = (file) => path.relative(process.cwd(), file);

const listFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full);
    return full.endsWith('.js') ? [full] : [];
  });

const files = listFiles(srcDir);
let failed = false;

// 1) فحص الصياغة لكل ملف
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failed = true;
    console.error(`❌ Syntax error in ${rel(file)}\n${err.stderr}`);
  }
}

// 2) تحميل كل الملفات: بيمسك require غلط وحروف الفولدرات وأي متغير بيئة ناقص
// (من غير server.js والسكريبتات لأنهم بيشغّلوا حاجة أول ما يتحمّلوا)
const skip = (file) =>
  file.endsWith('server.js') || file.includes(`${path.sep}scripts${path.sep}`);

for (const file of files.filter((f) => !skip(f))) {
  try {
    require(file);
  } catch (err) {
    failed = true;
    console.error(`❌ Cannot load ${rel(file)}: ${err.message}`);
  }
}

console.log(failed ? '\nCheck failed' : `\n✅ OK: ${files.length} files checked`);
process.exit(failed ? 1 : 0);