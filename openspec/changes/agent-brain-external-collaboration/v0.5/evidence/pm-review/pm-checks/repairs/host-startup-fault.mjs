// Diagnostic fault injection only. It delays the isolated Test Host child before startup;
// no product/SDK implementation is loaded or modified in that child.
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
const spawn = childProcess.spawn;
childProcess.spawn = function (command, args, options) {
  if (Array.isArray(args) && args.some(arg => typeof arg === 'string' && arg.endsWith('/scripts/host-entry.mjs'))) {
    return Reflect.apply(spawn, this, [command, ['--input-type=module', '--eval', 'setInterval(() => {}, 1000)'], options]);
  }
  return Reflect.apply(spawn, this, [command, args, options]);
};
syncBuiltinESMExports();
