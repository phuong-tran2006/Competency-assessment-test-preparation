import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
test('release secrets are separate, private, not logged, and never overwritten', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'vact-env-proof-'));
  const script = path.resolve('scripts/create-release-env.mjs');
  try {
    const configs = ['staging','production'].map((environment) => {
      const target = path.join(directory, '.env.' + environment);
      const stdout = execFileSync(process.execPath, [script, environment, environment + '.example.test', target], { encoding: 'utf8' });
      const data = Object.fromEntries(fs.readFileSync(target,'utf8').split('\n').filter((line)=>line.includes('=')).map((line)=>line.split('=')));
      assert.match(data.JWT_SECRET,/^[a-f0-9]{64}$/); assert.equal(stdout.includes(data.JWT_SECRET),false);
      assert.notEqual(data.JWT_SECRET,data.APP_DATABASE_PASSWORD);
      assert.throws(()=>execFileSync(process.execPath,[script,environment,environment+'.example.test',target],{stdio:'pipe'}));
      return data;
    });
    assert.notEqual(configs[0].JWT_SECRET,configs[1].JWT_SECRET);
    assert.notEqual(configs[0].POSTGRES_ADMIN_PASSWORD,configs[1].POSTGRES_ADMIN_PASSWORD);
  } finally {
    assert.equal(path.dirname(directory),path.resolve(os.tmpdir())); assert.ok(path.basename(directory).startsWith('vact-env-proof-'));
    fs.rmSync(directory,{recursive:true,force:true});
  }
});
