#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);const optionNames=new Set(['--product','--subtitle','--title','--pattern']);
const requested=args.find((argument,index)=>!argument.startsWith('--')&&!optionNames.has(args[index-1]));
if(!requested){console.error('用法：node scripts/init-web-prototype.mjs <目标HTML> [--pattern base|list] [--product 名称] [--subtitle 产品说明] [--title 页面标题]');process.exit(2)}
const option=(name,fallback)=>{const index=args.indexOf(name);return index>=0?args[index+1]||fallback:fallback};
const versioned=file=>{if(!fs.existsSync(file))return file;const parsed=path.parse(file);for(let index=2;index<100;index+=1){const candidate=path.join(parsed.dir,`${parsed.name}-v${index}${parsed.ext}`);if(!fs.existsSync(candidate))return candidate}throw new Error('无法生成可用版本文件名')};
const output=versioned(path.resolve(requested));
const pattern=option('--pattern','base');
const starters={base:'web-d-starter.html',list:'web-d-list-starter.html'};
if(!starters[pattern])throw new Error(`不支持的页面模式：${pattern}`);
const starter=`assets/${starters[pattern]}`;
let html=fs.readFileSync(path.join(root,starter),'utf8');
const values={PRODUCT_NAME:option('--product','Web 业务平台'),PRODUCT_SUBTITLE:option('--subtitle','业务管理'),PAGE_TITLE:option('--title','业务页面')};
for(const [key,value] of Object.entries(values))html=html.replaceAll(`__${key}__`,value);
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,html,'utf8');
console.log(JSON.stringify({status:'created',output,pattern,starter},null,2));
