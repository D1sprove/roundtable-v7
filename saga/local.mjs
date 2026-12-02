import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {execFile} from 'node:child_process';
import {editChapter,setDirection,discussStory} from './story-workbench.mjs';
import {StoryRuleError} from './world-skill.mjs';
import {aiModel,describeAIError} from './gm.mjs';
import {groupTimeline,nextGroup,premise,drawRoster,assignRosterNames} from './group.mjs';

const page=readFileSync(new URL('./index.html',import.meta.url));
const db=new DatabaseSync(process.env.STORY_DB || fileURLToPath(new URL('./story-saga.sqlite',import.meta.url)));
db.exec('CREATE TABLE IF NOT EXISTS story (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)');
const initial={world:premise,messages:[],group:{cards:[],turn:0,history:[],feedback:[],craft:[],setup:drawRoster()}};
const read=db.prepare('SELECT data FROM story WHERE id=1');
const write=db.prepare('INSERT INTO story VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data');
const load=()=>JSON.parse(read.get()?.data ?? JSON.stringify(initial));
let busy=false;

function state(room){
  const {history,cards,turn}=room.group;
  return {history,cards,turn,direction:room.group.direction??'',gmDiscussion:room.group.gmDiscussion??[],setup:cards.length?null:room.group.setup??[],finished:turn>=groupTimeline(room).length,model:aiModel,busy};
}
function json(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function readBody(req,limit){
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>limit)throw new StoryRuleError('提交的内容过长。');
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{throw new StoryRuleError('提交内容格式有误。');}
}
const workshopPaths=['/api/chapter/edit','/api/story/direction','/api/gm/discuss'];
export const server=createServer(async(req,res)=>{
  if(req.method==='GET'&&req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    return res.end(page);
  }
  if(req.method==='GET'&&req.url==='/api/story')return json(res,200,state(load()));
  if(req.method!=='POST'||!['/api/continue','/api/setup/draw','/api/setup/names',...workshopPaths].includes(req.url))return json(res,404,{error:'页面不存在'});
  if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return json(res,403,{error:'请在本地测试页继续'});
  if(req.headers['x-story-action']!=='continue')return json(res,400,{error:'请在本地测试页继续'});
  if(busy)return json(res,409,{error:'正在处理上一项操作，请稍后再试。'});
  const room=load();
  const thinking=req.headers['x-story-thinking']==='low'?'low':'off';
  if(workshopPaths.includes(req.url)){
    const discussing=req.url==='/api/gm/discuss';
    if(discussing&&!aiModel)return json(res,400,{error:'请在启动窗口配置模型。'});
    busy=true;
    try{
      const input=await readBody(req,req.url==="/api/chapter/edit"?100000:48000);
      if(req.url==='/api/chapter/edit')room.group=editChapter(room.group,input);
      else if(req.url==='/api/story/direction')room.group=setDirection(room.group,input.notes);
      else{
        const exchange=await discussStory(room.group,input.question,groupTimeline(room)[room.group.turn],thinking);
        room.group.gmDiscussion=[...(room.group.gmDiscussion??[]),exchange].slice(-8);
      }
      write.run(JSON.stringify(room));
    }catch(error){
      return json(res,error instanceof StoryRuleError?400:502,{error:error instanceof StoryRuleError?error.message:describeAIError(error)});
    }finally{busy=false;}
    return json(res,200,state(room));
  }
  if(req.url!=='/api/continue'){
    if(room.group.cards.length)return json(res,409,{error:'本局已开篇，角色姓名已记入存档。'});
    busy=true;
    try{
      if(req.url==='/api/setup/draw'){
        room.group.setup=drawRoster();
      }else{
        if(!room.group.setup?.length)throw new StoryRuleError('请先抽取出身。');
        let body='';
        for await(const chunk of req){
          body+=chunk;
          if(body.length>4096)throw new StoryRuleError('姓名提交过长。');
        }
        const input=JSON.parse(body);
        if(JSON.stringify(input.draw)!==JSON.stringify(room.group.setup.map(slot=>[slot.origin,slot.ending])))throw new StoryRuleError('出身已重新抽取，请刷新后再填写。');
        room.group.setup=assignRosterNames(room.group.setup,input.names);
      }
      write.run(JSON.stringify(room));
    }catch(error){
      return json(res,400,{error:error instanceof StoryRuleError?error.message:'姓名提交格式有误。'});
    }finally{busy=false;}
    return json(res,200,state(room));
  }
  if(!room.group.cards.length&&!room.group.setup?.every(slot=>slot.name))return json(res,409,{error:'请先确认七个名字，再开始剧情。'});
  if(!aiModel)return json(res,400,{error:'请关闭窗口，重新打开 start.cmd 并输入 API Key。'});
  if(state(room).finished)return json(res,409,{error:'七人战后归宿已写完'});
  busy=true;
  try{
    let result;
    try{
      result=await nextGroup(room,{thinking});
    }catch(error){
      if(!(error instanceof StoryRuleError)||error.message.includes('JSON'))throw error;
      result=await nextGroup(room,{thinking,correction:error.message});
    }
    room.group={...room.group,cards:result.cards,trackRings:result.trackRings,direction:"",timeline:result.timeline,turn:room.group.turn+1,history:[...room.group.history,result.story],craft:[...room.group.craft,result.craft].slice(-3)};
    write.run(JSON.stringify(room));
  }catch(error){
    console.error(error.message);
    return json(res,502,{error:(error instanceof StoryRuleError?error.message:describeAIError(error)+'（'+error.message+'）。')+'存档停留在上一幕，可以重试。'});
  }finally{
    busy=false;
  }
  return json(res,200,state(room));
});
server.on('error',error=>{
  if(error.code==='EADDRINUSE'){console.error('本地端口已被使用，可能已经启动。请打开 http://127.0.0.1:'+(process.env.STORY_PORT||3400));process.exitCode=1;}
  else throw error;
});
server.listen(Number(process.env.STORY_PORT||3400),'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+server.address().port;
  console.log('本地测试版已启动：'+url);
  if(process.env.STORY_OPEN==='1'&&process.platform==='win32')execFile('explorer.exe',[url],()=>{});
});
