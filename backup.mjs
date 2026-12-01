import { DatabaseSync, backup } from 'node:sqlite';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { constants } from 'node:fs';

const [source, destination, ...rest] = process.argv.slice(2);
if (!source || !destination || rest.length || resolve(source) === resolve(destination)) {
  throw new Error('用法：node backup.mjs 源数据库 新备份文件');
}

const temporary = mkdtempSync(join(tmpdir(), 'roundtable-'));
const snapshot = join(temporary, 'snapshot.sqlite');
try {
  const db = new DatabaseSync(source, {readOnly: true});
  try {
    await backup(db, snapshot);
  } finally {
    db.close();
  }
  const check = new DatabaseSync(snapshot, {readOnly: true});
  try {
    if (check.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('数据库完整性检查失败');
    check.prepare('SELECT id FROM rooms LIMIT 1').get();
  } finally {
    check.close();
  }
  copyFileSync(snapshot, destination, constants.COPYFILE_EXCL);
  console.log('备份完成：' + resolve(destination));
} finally {
  rmSync(temporary, {recursive: true, force: true});
}
