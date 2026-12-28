const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../docs/index.html'), 'utf8');
const functions = source.slice(source.indexOf('    async function loadRepositories()'), source.lastIndexOf('</script>'));
const repo = {name:'test', has_pages:true, html_url:'https://github.com/example/test'};
const response = value => ({ok:true, json:async () => value});
function context(fetch) {
  const ctx = vm.createContext({
    endpoint:'https://api.github.com/test', fetch, AbortController,
    setTimeout: fn => setTimeout(fn, 10), clearTimeout,
    console: {warn() {}}
  });
  vm.runInContext(functions, ctx);
  return ctx;
}
test('hung bundled request falls back to recent live repos', async () => {
  const ctx = context((url, options) => url.startsWith('https:') ?
    Promise.resolve(response([repo])) : new Promise((resolve,reject) => {
      options.signal.addEventListener('abort', () => reject(new Error('timeout')));
    }));
  assert.equal((await ctx.loadRepositories())[0].name, 'test');
});
test('malformed live list falls back to valid bundle', async () => {
  const ctx = context(async url => response(url.startsWith('https:') ? [null] : [repo]));
  assert.equal((await ctx.loadRepositories())[0].name, 'test');
});
test('malformed bundle falls back to live list', async () => {
  const ctx = context(async url => response(url.startsWith('https:') ? [repo] : [{...repo, description:123}]));
  assert.equal((await ctx.loadRepositories())[0].name, 'test');
});
