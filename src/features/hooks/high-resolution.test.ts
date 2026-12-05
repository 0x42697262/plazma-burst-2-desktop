import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { buildPlan } from './services/plan.ts';
import { imageSizeOf, readImageSize } from './adapters/image-size.ts';
import { PNG_SIGNATURE } from './constants.ts';

const pngHeader = (width: number, height: number): Buffer => {
  const header = Buffer.alloc(24);
  Buffer.from(PNG_SIGNATURE).copy(header);
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return header;
};

test('stock asset dimensions are read from PNG and JPEG headers; bad paths and missing images return null', () => {
  assert.deepEqual(imageSizeOf(pngHeader(4068, 3713)), [4068, 3713]);
  assert.deepEqual(imageSizeOf(Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 7, 8, 0x01, 0x90, 0x03, 0x20, 0xff, 0xd9])), [800, 400]);
  assert.equal(imageSizeOf(Buffer.from('bad')), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-stock-image-'));
  try {
    fs.writeFileSync(path.join(dir, 'stock.png'), pngHeader(100, 80));
    assert.deepEqual(readImageSize(dir, './stock.png?v=2'), [100, 80]);
    assert.equal(readImageSize(dir, '../stock.png'), null);
    assert.equal(readImageSize(dir, 'missing.jpg'), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function spriteCode(compact: boolean): string {
  const names = compact ? ['ŝ', 'α', 'bitmap', 'ρ', 'loc', 'size', 'part'] : ['sheetPath', 'quality', 'drawable', 'ratio', 'img', 'scale', 'part'];
  const [sheetPath, quality, drawable, ratio, img, scale, part] = names;
  const separator = compact ? ',' : ';let ';
  const imageConstructor = compact ? 'new Image' : 'new Image()';
  const bool = compact ? '!1' : 'false';
  const source = `
class SpriteSheets {
  static recognized_parts={};
  static GetColorTransformedVersionOf(source,tint){let hash=0;return SpriteSheets.tint(source,tint,hash);}
  static tint(source,tint,hash){
    let copy=canvas();copy.width=source.width;copy.height=source.height;
    let ctx=copy.getContext("2d");ctx.filter=tint.toCSSFilter(${compact ? '!0' : ''});ctx.drawImage(source,0,0);return {copy,hash};
  }
}
function drawFrame(frame,image,${scale},graphics){
  if(frame.image)graphics.drawImage(frame.image,0,0,frame.sw,frame.sh,-frame.rx*${scale},-frame.ry*${scale},frame.sw*${scale},frame.sh*${scale});
  else graphics.drawImage(image,frame.sx,frame.sy,frame.sw,frame.sh,-frame.rx*${scale},-frame.ry*${scale},frame.sw*${scale},frame.sh*${scale});
}
function skyLoad(skyImage,skyCanvas,skyScale,idx){
  let skyPart={frames:[{sx:0,sy:0,sw:32,sh:32,rotation:0,rx:0,ry:0}]};
  skyImage.onload=()=>{
    if(skyCanvas!==skyImage){skyCanvas.width=Math.round(skyImage.width*skyScale);skyCanvas.height=Math.round(skyImage.height*skyScale);skyCanvas.getContext("2d").drawImage(skyImage,0,0,skyCanvas.width,skyCanvas.height);}
    skyPart.frames[idx].sw=skyCanvas.width;skyPart.frames[idx].sh=skyCanvas.height;
  };
  skyImage.onload();return skyPart.frames[idx];
}
function sheetLoad(${sheetPath},${quality},unused=${bool}){let ${drawable}=null${separator}${img}=${imageConstructor}${separator}${ratio}=1;
  ${ratio}=${quality};${drawable}=canvas();
  let key=${sheetPath}+${quality};localforage.getItem(key,()=>{
    if(globalThis.fromCache){
      ${img}.onload=()=>{${drawable}.width=Math.round(${img}.width);${drawable}.height=Math.round(${img}.height);${drawable}.getContext("2d").drawImage(${img},0,0);};
    }else{
      ${img}.onload=()=>{${drawable}.width=Math.round(${img}.width*${ratio});${drawable}.height=Math.round(${img}.height*${ratio});${drawable}.getContext("2d").drawImage(${img},0,0,${drawable}.width,${drawable}.height);};
    }
  });
  const ${part}={frames:[]};const data=[[10,20,30,40,0,5,6]];
  for(let index=0;index<data.length;index++)${part}.frames.push({sx:data[index][0]*${ratio},sy:data[index][1]*${ratio},sw:data[index][2]*${ratio},sh:data[index][3]*${ratio},rotation:data[index][4]*${ratio},rx:data[index][5]*${ratio},ry:data[index][6]*${ratio},image:null});
  ${img}.onload();return {frame:${part}.frames[0],image:${drawable}};
}
function cutFrame(frame,image){
  frame.image=canvas();frame.image.width=frame.sw;frame.image.height=frame.sh;
  frame.image.getContext("2d").drawImage(image,frame.sx,frame.sy,frame.sw,frame.sh,0,0,frame.sw,frame.sh);
}
`;
  const renamed: Record<string, string> = { sx: 'Σx', sy: 'Σy', sw: 'wide', sh: 'tall', rx: 'originX', ry: 'originY' };
  return compact ? source.replace(/\b(?:sx|sy|sw|sh|rx|ry)\b/g, field => renamed[field] ?? field) : source;
}

const graphicsCode = (compact: boolean) => `
const library_bitmap_datas={}; const libraryPath='flash_export/just_sounds_and_bitmaps.html';
function LoadLibraryFiles(src,img){
  let ${compact ? 'source=src,promise' : 'source=src;let promise'}=new Promise((resolve,reject)=>{img.onload=()=>{resolve();};img.onload();});
  return promise;
}
`;
const flashCode = `
class Graphics {}
class BitmapData {constructor(ctx){this.ctx=ctx;}copy(other){this.ctx.drawImage(other,0,0);}}
function pattern(ctx,bitmap){return ctx.createPattern(bitmap,"repeat");}
`;

const customHooks = ['high-resolution-assets.js', 'high-resolution-images.js', 'sky-tint-fix.js'];
const missingHooks = customHooks.filter(file => !fs.existsSync(path.resolve('hooks', file)));
const skipCustomHooks = missingHooks.length ? `Optional local hooks absent: ${missingHooks.join(', ')}` : false;

function setup(compact: boolean) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb2-hires-'));
  const gameDir = path.join(dir, 'game');
  const hooksDir = path.join(dir, 'hooks');
  const scripts = compact ? ['gamelogic/changed-digest.js', 'gamelogic/new-graphics.js', 'gamelogic/another-digest.js'] : ['scripts/spritesheets.js', 'scripts/graphics.js', 'scripts/flash.js'];
  const write = (relative: string, data: string | Buffer) => {
    const file = path.join(gameDir, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  };
  write('index.html', compact ? '<script src="entry.js?v=7"></script>' : scripts.map(file => `<script src="${file}"></script>`).join(''));
  if (compact) {
    write('entry.js', 'var ready = true;');
    write('gamelogic/scripts-manifest.json', JSON.stringify({ order: scripts }));
  }
  write(scripts[0]!, spriteCode(compact));
  write(scripts[1]!, graphicsCode(compact));
  write(scripts[2]!, flashCode);
  write('flash_export/guns.png', pngHeader(100, 80));
  write('flash_export/sky/frame0001.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 7, 8, 0x01, 0x90, 0x03, 0x20, 0xff, 0xd9]));
  write('flash_export/images/asphalt.png', pngHeader(100, 80));
  fs.mkdirSync(hooksDir);
  for (const file of customHooks) {
    fs.copyFileSync(path.resolve('hooks', file), path.join(hooksDir, file));
  }
  return { dir, gameDir, hooksDir, scripts };
}

for (const compact of [false, true]) test(`high-resolution rendering preserves logical dimensions in ${compact ? 'manifest/minified' : 'classic'} scripts without name mappings`, { skip: skipCustomHooks }, async () => {
  const { dir, gameDir, hooksDir, scripts } = setup(compact);
  try {
    const plan = buildPlan({ gameDir, hooksDir });
    assert.deepEqual(plan.hooks.map(hook => [hook.name, hook.status, hook.error]), [
      ['high-resolution-assets', 'loaded', ''], ['high-resolution-images', 'loaded', ''], ['sky-tint-fix', 'loaded', ''],
    ]);
    assert.deepEqual(plan.imageSizes['flash_export/guns.png'], [100, 80]);
    const context = vm.createContext({});
    const run = (code: string): any => vm.runInContext(code, context);
    run(`
      var calls=[], cacheKeys=[], fromCache=false, nextSize=[200,160];
      function canvas(){return {width:0,height:0,getContext(){return {drawImage(...args){calls.push(args.slice(1));}}}};}
      class Image {constructor(){[this.width,this.height]=nextSize;this.naturalWidth=this.width;this.naturalHeight=this.height;}}
      var localforage={getItem(key,fn){cacheKeys.push(key);fn();}};
      class DOMMatrix {constructor(values){this.values=values;}}
    `);
    for (const file of scripts) vm.runInContext(plan.files.get(file)!, context, { filename: file });
    const json = (code: string): any => JSON.parse(run(`JSON.stringify(${code})`));
    run('var loaded=sheetLoad("flash_export/guns",1); var graphics={drawImage(...args){calls.push(args.slice(1));}};drawFrame(loaded.frame,loaded.image,2,graphics);');
    assert.deepEqual(json('calls.at(-1)'), [20, 40, 60, 80, -10, -12, 60, 80]);
    run('cutFrame(loaded.frame,loaded.image);drawFrame(loaded.frame,loaded.image,2,graphics);');
    assert.deepEqual(json('[loaded.frame.image.width,loaded.frame.image.height,calls.at(-1)]'), [60, 80, [0, 0, 60, 80, -10, -12, 60, 80]]);
    run('nextSize=[400,320];var oversized=sheetLoad("flash_export/guns",1);');
    assert.deepEqual(json('[oversized.image.width,oversized.image.height,oversized.frame.$pb2Src]'), [200, 160, { x: 2, y: 2 }]);
    run('nextSize=[100,80];var stock=sheetLoad("flash_export/guns",1);');
    assert.deepEqual(json('[stock.image.width,stock.image.height,stock.frame.$pb2Src]'), [100, 80, { x: 1, y: 1 }]);
    run('fromCache=true;nextSize=[100,80];var cached=sheetLoad("flash_export/guns",0.5);');
    assert.deepEqual(json('cached.frame.$pb2Src'), { x: 2, y: 2 });
    assert.match(run('cacheKeys[0]'), /pb2-hires-v2/);
    run('nextSize=[1600,800];var skyCanvas=canvas();var sky=skyLoad(new Image(),skyCanvas,1,0);drawFrame(sky,skyCanvas,1,graphics);');
    assert.deepEqual(json('calls.at(-1)'), [0, 0, 1600, 800, 0, 0, 800, 400]);
    await run('nextSize=[200,160];var single=new Image();LoadLibraryFiles("flash_export/images/asphalt.png",single)');
    assert.deepEqual(json('[single.width,single.height,single.naturalWidth,single.$pb2Ratio]'), [100, 80, 200, { x: 2, y: 2 }]);
    run('var repeating=pattern({createPattern(){return {setTransform(m){this.matrix=m.values;}}}},single);var bitmap=new BitmapData(graphics);bitmap.copy(single);');
    assert.deepEqual(json('repeating.matrix'), [0.5, 0, 0, 0.5, 0, 0]);
    assert.deepEqual(json('calls.at(-1)'), [0, 0, 100, 80]);
    run('var tinted=SpriteSheets.GetColorTransformedVersionOf(single,{r:1,g:2,b:3,toCSSFilter(force){globalThis.tintForced=force;return "none";}});');
    assert.deepEqual(json('calls.at(-1)'), [0, 0, 100, 80]);
    assert.equal(run('tintForced'), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
