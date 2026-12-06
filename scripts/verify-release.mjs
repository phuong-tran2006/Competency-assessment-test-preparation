import { execFileSync } from 'node:child_process';
if (!process.env.npm_execpath) throw new Error('Run through npm run verify');
for (const [folder, command] of [['backend','check:types'],['backend','test'],['backend','build'],['backend','validate:bank'],['frontend','build'],['frontend','lint']]) {
  execFileSync(process.execPath,[process.env.npm_execpath,'--prefix','apps/'+folder,'run',command,...(command==='test'?['--','--runInBand']:[])],{stdio:'inherit'});
}
