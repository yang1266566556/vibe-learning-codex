import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {startCodexAgent} from './codex-agent.mjs';
import os from 'node:os';

function fake(events,status,beforeClose=()=>{}) {
 return (_exe,args,options)=>{
  assert(args.includes('read-only')&&args.includes('never')&&args.includes('--ephemeral')&&args.includes('--ignore-user-config'));
  assert(args.includes('shell_tool')&&args.includes('view_image')&&args.includes('apps'));
  assert.equal(options.shell,undefined);
  const child=new EventEmitter();
  child.stdout=new PassThrough();child.stderr=new PassThrough();
  child.stdin=new Writable({write(_x,_e,cb){cb()}});
  child.kill=()=>true;
  setImmediate(()=>{child.stdout.end(events.map(x=>JSON.stringify(x)).join('\n')+'\n');setImmediate(()=>{beforeClose();child.emit('close',status)});});
  return child;
 };
}
const ev=(type,text)=>({type,item:{id:'a1',type:'agent_message',text}});
const lines='{"t":"text","md":"一次线性函数"}\n{"t":"view","kind":"draw","title":"斜率","alt":"递增直线","svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 100 100\\"><line x1=\\"10\\" y1=\\"90\\" x2=\\"90\\" y2=\\"10\\" /></svg>"}';
const collected=[];const statuses=[];
const run=startCodexAgent({prompt:'解释线性函数',cwd:os.tmpdir(),tools:'learn',onDelta:d=>collected.push(d),onStatus:s=>statuses.push(s)},fake([{type:'item.started',item:{type:'web_search'}},ev('item.updated',lines.slice(0,35)),ev('item.completed',lines),{type:'turn.completed'}],0,()=>assert.equal(collected.join(''),lines,'answer text and SVG must be forwarded before CLI exit')));
const o=await run.done;
assert.equal(o.text,lines);assert.equal(o.model,'Codex');assert.equal(collected.join(''),lines);assert.equal(statuses.length,1);
const quota=await startCodexAgent({prompt:'test',cwd:os.tmpdir(),tools:'none'},fake([{type:'turn.failed',error:{message:'You’ve hit your usage limit'}}],1)).done;
assert.equal(quota.error,'rate_limited');
const aborted=startCodexAgent({prompt:'test',cwd:os.tmpdir(),tools:'none'},fake([],0));aborted.kill();assert.equal((await aborted.done).error,'cancelled');
console.log('3 checks passed: web status + text and SVG protocol, quota, cancellation');
