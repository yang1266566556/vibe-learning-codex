// Windows/Codex adapter for the upstream startAgent() contract.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { spawn } from 'node:child_process';

const MAX_RESULT = 1024 * 1024;
function command(env) {
  if (process.platform !== 'win32') return { exe:'codex', prefix:[] };
  const npm = path.join(env.APPDATA || path.join(os.homedir(),'AppData','Roaming'), 'npm','node_modules','@openai','codex');
  const target = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  const native = path.join(npm,'node_modules','@openai','codex-win32-'+arch,'vendor',target+'-pc-windows-msvc','bin','codex.exe');
  const js = path.join(npm,'bin','codex.js');
  if (fs.existsSync(native)) return {exe:native,prefix:[]};
  if (fs.existsSync(js)) return {exe:process.execPath,prefix:[js]};
  return {exe:'codex.exe',prefix:[]};
}
export function classify(message) {
  if (/usage limit|rate.limit|quota|too many requests|429|usage_limit_reached/i.test(message)) return 'rate_limited';
  if (/not logged in|unauthorized|credentials|authentication|401/i.test(message)) return 'session_expired';
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|failed to connect|fetch failed/i.test(message)) return 'network';
  return 'upstream_error';
}
const flags = ['--ignore-user-config','--skip-git-repo-check','--ephemeral','--sandbox','read-only',
 '--disable','shell_tool','--disable','unified_exec','--disable','apps','--disable','plugins',
 '--disable','skill_mcp_dependency_install','--disable','view_image','--disable','skill_search'];
export function startCodexAgent({prompt,cwd,tools,onDelta=()=>{},onStatus=()=>{}}, spawnImpl=spawn) {
 const env={...process.env,RUST_LOG:'error'};
 // Use the existing Codex sign-in; never forward a provider override/key from the shell.
 for (const k of ['OPENAI_API_KEY','CODEX_API_KEY','OPENAI_BASE_URL','CODEX_OPENAI_BASE_URL','CODEX_THREAD_ID','CLAUDECODE']) delete env[k];
 const {exe,prefix}=command(env);
 const web=tools==='learn'||tools==='research'?'cached':'disabled';
 const argv=[...prefix,'--ask-for-approval','never','exec',...flags,'-c', 'web_search="'+web+'"','--json','-'];
 const guard='你是本地学习页的中文图解导师。按题目自带的格式返回正文，不输出过程说明；开题输出单个 JSON，问答若要求 NDJSON 则逐行输出，不加 Markdown 代码围栏。不要运行命令、访问本地路径或写文件。不要声称已访问未提供的本地资料。';
 let settle; const done=new Promise(r=>{settle=r}); let child,over=false,stderr='',errors='',last='',partial='',timer;
 const finish=(result)=>{if(over)return; over=true;clearTimeout(timer);settle(result)};
 const kill=()=>{if(!over){finish({error:'cancelled',text:''});child?.kill()}};
 try {child=spawnImpl(exe,argv,{cwd,env,windowsHide:true,stdio:['pipe','pipe','pipe']})}
 catch(e){finish({error:'no_cli',message:'找不到可用的 Codex CLI。',text:''});return {done,kill}}
 timer=setTimeout(()=>{finish({error:'network',message:'等待 Codex 回答超时。',text:''});child.kill()},240000);timer.unref?.();
 child.on('error',e=>finish({error:e.code==='ENOENT'?'no_cli':'upstream_error',message:e.code==='ENOENT'?'找不到 Codex CLI。':'无法启动 Codex。',text:''}));
 child.stdin.on('error',()=>{});
 child.stdin.end(guard+'\n\n'+String(prompt));
 child.stderr.on('data',buf=>{stderr=(stderr+buf.toString()).slice(-5000)});
 readline.createInterface({input:child.stdout,crlfDelay:Infinity}).on('line',line=>{
   if(over)return;
   let evt;try{evt=JSON.parse(line)}catch{return}
   if(evt.type==='error'||evt.type==='turn.failed'){errors=String(evt.error?.message||evt.message||errors).slice(0,800);return}
   const item=evt.item||{};
   if((evt.type==='item.started'||evt.type==='item.completed')&&item.type==='web_search'&&evt.type==='item.started') {onStatus('正在查找公开资料');return}
   if(item.type!=='agent_message'||item.phase==='commentary')return;
   if(typeof item.text!=='string'||item.text.length>MAX_RESULT)return;
   if(evt.type==='item.updated'&&item.text.startsWith(partial)) {
    const delta=item.text.slice(partial.length);partial=item.text;if(delta)onDelta(delta);
   }
   if(evt.type==='item.completed'&&item.text.trim()){
    last=item.text;
    if(!last.startsWith(partial)) {onStatus('收到完整回答');partial=''}
    const delta=last.slice(partial.length);
    partial=last;if(delta)onDelta(delta);
   }
 });
 child.on('close',code=>{
  if(over)return;
  if(code===0&&!errors&&last.trim()){
   if(partial&&last.startsWith(partial)){if(last.length>partial.length)onDelta(last.slice(partial.length))}
   else{if(partial)onStatus('收到完整回答');onDelta(last)}
   finish({text:last,model:'Codex'});return;
  }
  const kind=classify(errors||stderr);
  const msg={rate_limited:'Codex 账号额度暂不可用。请查看 Codex 的用量页。',session_expired:'需要先在 Codex 登录。',network:'暂时无法连接 Codex。',upstream_error:'Codex 未返回可用内容。'}[kind];
  finish({error:kind,message:msg,text:''});
 });
 return {done,kill};
}
