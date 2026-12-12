
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { setTimeout as pause } from 'node:timers/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.VIBE_TEST_PLAYWRIGHT || 'playwright');
const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'vibe-codex-ui-'));
let svc, browser;
try {
 const port = await new Promise((resolve,reject)=>{
  const s=net.createServer().once('error',reject).listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});
 });
 const base='http://127.0.0.1:'+port;
 const slug='fixture';
 const d=path.join(dir,slug,'data','qa'); await fs.mkdir(d,{recursive:true});
 await fs.writeFile(path.join(dir,slug,'topic.json'),JSON.stringify({schema:2,slug,title:'Synthetic fixture',sources:[],starters:[]}));
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 110"><text x="10" y="20">Shared label</text><g data-step="1-1"><text x="10" y="45">Old label</text></g><g data-step="2-2"><text x="10" y="45">New label</text></g><g data-say="1"><text x="10" y="80">Old embedded prose</text></g><g data-say="2"><text x="10" y="80">New embedded prose</text></g></svg>';
 const steps={t:'view',kind:'steps',title:'Steps',alt:'Steps',steps:[{say:'First caption'},{say:'Second caption'}],svg};
 const quiz={t:'fold',kind:'quiz',title:'Which metric counts missed cases?',md:'**Recall** counts missed cases.'};
 await fs.writeFile(path.join(d,'fixture.json'),JSON.stringify({id:'fixture',q:'Question',at:new Date().toISOString(),blocks:[steps,quiz]}));
 svc=spawn(process.execPath,[fileURLToPath(new URL('./serve.mjs',import.meta.url)),'run'],{env:{...process.env,VIBE_LEARNING_HOME:dir,VIBE_LEARNING_PORT:String(port)},stdio:'ignore',windowsHide:true});
 let healthy=false;for(let i=0;i<30;i++){try{healthy=(await (await fetch(base+'/__vl')).json()).pid===svc.pid;if(healthy)break}catch{}await pause(100)}
 assert(healthy,'isolated app did not start');
 const res=await fetch(base+'/api/new',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({q:'Synthetic opening question',prepare:false})});assert(res.ok);
 const newTopic=await res.json();
 assert.equal(JSON.parse(await fs.readFile(path.join(dir,newTopic.slug,'topic.json'),'utf8')).preparing,undefined,'opening question spawned background preparation');
 browser=await chromium.launch({executablePath:process.env.VIBE_TEST_BROWSER || undefined,headless:true});
 for(const width of [1200,390]){
  const page=await browser.newPage({viewport:{width,height:840}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/'+slug+'/');
  const fig=page.locator('.st').first();
  await fig.waitFor();
  const visible=async(s)=>(fig.getByText(s,{exact:true})).isVisible();
  assert(await visible('First caption'));assert(!(await visible('Second caption')));
  assert(await visible('Old label'));assert(!(await visible('New label')));
  await fig.getByRole('button',{name:'下一步'}).click();
  assert(!(await visible('First caption')));assert(await visible('Second caption'));
  assert(!(await visible('Old label')));assert(await visible('New label'));
  assert(!(await visible('Old embedded prose')));assert(!(await visible('New embedded prose')));assert(await visible('Shared label'));
  await fig.getByRole('button',{name:'上一步'}).click();
  assert(await visible('First caption'));assert(!(await visible('Second caption')));
  const card=page.getByRole('region',{name:'学习自测'});
  assert(await card.getByText(quiz.title,{exact:true}).isVisible());
  assert(!(await card.getByText('参考答案与解析',{exact:true}).isVisible()));
  await card.getByText('查看答案与解析',{exact:true}).click();
  assert(await card.getByText('参考答案与解析',{exact:true}).isVisible());
  assert(await card.getByText('Recall',{exact:true}).isVisible());
  await card.getByText('收起解析',{exact:true}).click();
  assert(!(await card.getByText('参考答案与解析',{exact:true}).isVisible()));
  assert.deepEqual(errors,[]);
  console.log('PASS width='+width+': next/back, no layered captions, quiz reveal/hide');
  await page.close();
 }

 if(process.env.VIBE_TEST_LIVE==='1'){
  const q='用分步图说明：在有序数组 [2, 5, 8, 12, 16, 23, 38] 里用二分查找找到 23。标出区间、中点和下一步；不要联网。';
  const page=await browser.newPage({viewport:{width:1200,height:840}});
  const start=Date.now();
  let streamAt=null;
  page.on('response',res=>{if(res.url().endsWith('/api/ask'))streamAt=Date.now()-start;});
  await page.goto(base+'/'+newTopic.slug+'/?ask='+encodeURIComponent(q));
  let figureAt=null, note='';
  const until=start+247000;
  while(Date.now()<until){
   const toast=await page.locator('#toast').innerText();
   if(await page.locator('#toast').isVisible()&&toast){note=toast;break}
   if(figureAt===null && await page.locator('#main .dw svg').first().isVisible()){figureAt=Date.now()-start; console.log('First visible SVG ms='+figureAt);}
   const count=(await fs.readdir(path.join(dir,newTopic.slug,'data','qa')).catch(()=>[])).filter(x=>x.endsWith('.json'));
   if(count.length===1){
    const qa=JSON.parse(await fs.readFile(path.join(dir,newTopic.slug,'data','qa',count[0]),'utf8'));
    const blocks=qa.blocks || [];
    const figure=blocks.find(b=>b.t==='view'&&typeof b.svg==='string'&&b.svg.includes('<svg'));
    assert(!qa.interrupted && figure && blocks.some(b=>b.t==='text'&&b.md.trim()),'actual answer must finish with useful text and SVG');
    assert.match(JSON.stringify(blocks),/12/);assert.match(JSON.stringify(blocks),/23/);
    await page.reload();await page.locator('#main .dw svg').first().waitFor({state:'visible',timeout:10000});
    console.log(JSON.stringify({live:'passed',streamAt,figureAt,finishMs:Date.now()-start,kind:figure.kind}));
    note='PASS';break;
   }
   await pause(450);
  }
  if(note!=='PASS') console.log(JSON.stringify({live:'blocked',streamAt,figureAt,error:note||'timeout'}));
  await page.close();
 }
}
finally {
 if(browser) await browser.close();
 if(svc && svc.exitCode===null && svc.signalCode===null) { const end=new Promise(r=>svc.once('exit',r));svc.kill();await Promise.race([end,pause(3000)]); }
 await fs.rm(dir,{recursive:true,force:true});
}
