from pathlib import Path
root=Path('/workspace/issue167-r2-independent/ci175-diagnosis')
for name in ['candidate','baseline']:
 p=root/name/'src/host/native-session-snapshot.ts'
 s=p.read_text()
 needle='  const before = await fs.lstat(file);'
 insert='''  const before = await fs.lstat(file);
  // Independent diagnostic scheduling only: retain every original read check.
  const diagnosticGate = process.env.DIAG_GATE_ROOT;
  if (diagnosticGate && new Error().stack?.includes('savedTaskHistory') && await fs.access(diagnosticGate + '/armed').then(() => true, () => false)) {
    await fs.unlink(diagnosticGate + '/armed');
    await fs.writeFile(diagnosticGate + '/entered.json', JSON.stringify({ file, before: {size: before.size, mtimeMs: before.mtimeMs, ctimeMs: before.ctimeMs, ino: before.ino, dev: before.dev}, at: Date.now() }));
    const diagnosticDeadline = Date.now() + 10000;
    while (!await fs.access(diagnosticGate + '/release').then(() => true, () => false)) {
      if (Date.now() > diagnosticDeadline) throw Error('diagnostic_gate_timeout');
      await new Promise(resolve => setTimeout(resolve, 2));
    }
    const diagnosticAfter = await fs.lstat(file);
    console.error(JSON.stringify({kind:'ci175-gated-read',file,before:{size:before.size,mtimeMs:before.mtimeMs,ctimeMs:before.ctimeMs},after:{size:diagnosticAfter.size,mtimeMs:diagnosticAfter.mtimeMs,ctimeMs:diagnosticAfter.ctimeMs},at:Date.now()}));
  }'''
 assert s.count(needle)==1
 p.write_text(s.replace(needle,insert))
 p=root/name/'.local/ci175-runtime.test.ts'
 s=p.read_text().replace("import { readFile } from 'node:fs/promises';","import { readFile, writeFile, stat } from 'node:fs/promises';")
 needle='  releaseConfig();\n  const afterConfig = await idle(changed);'
 insert='''  const gateRoot = process.env.DIAG_GATE_ROOT!;
  await writeFile(gateRoot + '/armed', 'third-run-saved-history-only');
  const gateController = (async () => {
    const deadline = Date.now() + 10000;
    let entered: any;
    while (!entered) {
      entered = await readFile(gateRoot + '/entered.json', 'utf8').then(JSON.parse, () => undefined);
      if (Date.now() > deadline) throw Error('gate_not_entered');
      if (!entered) await new Promise(resolve => setTimeout(resolve, 2));
    }
    releaseConfig();
    let after: any;
    do {
      after = await stat(entered.file);
      if (Date.now() > deadline) throw Error('actual_native_did_not_append');
      if (after.size === entered.before.size) await new Promise(resolve => setTimeout(resolve, 2));
    } while (after.size === entered.before.size);
    await writeFile(gateRoot + '/actual-append.json', JSON.stringify({entered,after:{size:after.size,mtimeMs:after.mtimeMs,ctimeMs:after.ctimeMs},at:Date.now()}));
    await writeFile(gateRoot + '/release', 'allow-original-read-checks');
  })();
  t.after(() => gateController);
  const afterConfig = await idle(changed);'''
 assert s.count(needle)==1
 (root/name/'.local/ci175-gated.test.ts').write_text(s.replace(needle,insert))
