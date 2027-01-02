import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const load=path=>readFileSync(join(root,path),'utf8');
const vendor='assets/vendor/three-0.160.0/';
const imports=page=>JSON.parse(load(page).match(/<script type="importmap">(.+?)<\/script>/)[1]).imports;
test('Game import maps point to the same local Three.js release and do not require CDN access',()=>{
  const pages=['play','taipei','ride','freeway',...Object.keys(JSON.parse(load('assets/data/freeway/roads.json'))).map(id=>'freeway/'+id)];
  for(const page of pages){
    const path=page+'/index.html';
    const map=imports(path);
    assert.equal(resolve(root,page,map.three),join(root,vendor,'three.module.min.js'));
    assert.doesNotMatch(load(path),/cdn\.jsdelivr\.net/);
    if(!page.startsWith('freeway')){
      assert.equal(resolve(root,page,map['three/addons/']),join(root,vendor,'addons'));
      assert.ok(load(path).includes('rel="modulepreload" href="'+map.three+'"'));
    }
  }
  assert.match(load(vendor+'LICENSE.txt'),/MIT License/);
  assert.match(load(vendor+'three.module.min.js'),/Three.js Authors/);
});
test('All Three.js addon imports used by the site resolve, including transitive modules',()=>{
  const checked=new Set();
  function scan(file){
    if(checked.has(file))return;
    checked.add(file);
    for(const [,dep] of load(file).matchAll(/from\s+['"]([^'"]+\.js)['"]/g)){
      if(dep.startsWith('three/addons/'))scan(vendor+dep.slice(6));
      if(file.startsWith(vendor)&&dep.startsWith('.'))scan(join(dirname(file),dep));
    }
  }
  for(const mode of ['game','freeway','ride']){
    const folder='assets/js/'+mode;
    for(const file of readdirSync(join(root,folder)))if(file.endsWith('.js'))scan(join(folder,file));
  }
  assert.ok([...checked].filter(f=>f.startsWith(vendor)).length>=10);
});
