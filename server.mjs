import * as saga from './saga/group.mjs';
import {StoryRuleError} from './saga/world-skill.mjs';
import http from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { campaign, difficulties, stages, legend, awakening, chaptersFor } from './campaign.mjs';
import { readFileSync } from 'node:fs';
import { aiModel, consultScene, describeAIError, discussSetup, draftCard, initialCharacter, resolveRound, reviewScene } from './gm.mjs';

import { promisify } from 'node:util';
import { scrypt, timingSafeEqual } from 'node:crypto';
import { nextGroup, groupTimeline, premise } from './group.mjs';
import { makeEncounter } from './gm.mjs';
const derive = promisify(scrypt);
const db = new DatabaseSync(process.env.ROOM_DB || 'rooms.sqlite');
const schemaVersion = db.prepare('PRAGMA user_version').get().user_version;
if (schemaVersion > 2) throw new Error('存档来自更新的版本，请使用兼容的程序');
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, data TEXT NOT NULL)');
const read = db.prepare('SELECT data FROM rooms WHERE id = ?');
const write = db.prepare('INSERT INTO rooms VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data');
db.exec('CREATE TABLE IF NOT EXISTS archives(room_id TEXT NOT NULL, round INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(room_id, round))');
db.exec('BEGIN; CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY,salt TEXT NOT NULL,digest TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT NOT NULL,expires INTEGER NOT NULL); PRAGMA user_version=2; COMMIT');
const sessionToken = req => (req.headers.cookie || '').split(';').map(x=>x.trim()).find(x=>x.startsWith('rt_session='))?.slice(11) || '';
const accountOf = req => db.prepare('SELECT name FROM sessions WHERE token=? AND expires>?').get(hash(sessionToken(req)),Date.now())?.name;
const attempts = new Map();
const generating = new Set();
const insertArchive = db.prepare('INSERT INTO archives VALUES (?, ?, ?)');
const readArchive = db.prepare('SELECT data FROM archives WHERE room_id = ? AND round = ?');
const streams = new Map();
const settling = new Set();
const discussing = new Set();
const reviewing = new Set();
const drafting = new Set();
const consulting = new Set();
const attributes = ['强攻', '敏捷', '感知', '控制', '辅助'];
function checkFor(room, player) {
  const index = room.approaches?.[player.id];
  if (index == null || !player.card || !room.actions[player.id]) return null;
  const roll = 1 + parseInt(hash(player.key + ':' + room.round).slice(0, 8), 16) % 20;
  const tier = Math.floor(player.card.level / 20);
  const posture = room.postures?.[player.id] || 'balanced';
  const fatigue = room.fatigue?.[player.id] || 0;
  const helpers = room.players.filter(p => p.id !== player.id && room.actions[p.id] && room.postures?.[p.id] === 'assist' && room.supportTargets?.[p.id] === player.id);
  const teamwork = helpers.length ? 2 : 0;
  const mastery = room.chapters ? 2 + room.campaign.stage : 0;
  const bonus = mastery + player.card.stats[index] + tier + teamwork + (posture === 'burst' ? 3 : posture === 'assist' ? -1 : 0) - fatigue;
  const difficulty = difficulties[room.difficulty || 'standard'];
  return {attribute: attributes[index], posture, fatigue, tier, teamwork, roll, bonus, total: roll + bonus, difficulty, success: roll + bonus >= difficulty};
}
const html = readFileSync(new URL('./index.html', import.meta.url));
const random = () => randomBytes(18).toString('hex');
const hash = token => createHash('sha256').update(token).digest('hex');
const cookie = id => 'rt_' + id;
function fail(status, message) { throw Object.assign(new Error(message), { status }); }
function nickname(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(400, label + '须为 1–' + max + ' 字');
  return value.trim();
}
function online(room, id) {
  return [...(streams.get(room.id) || [])].some(client => client.me.id === id);
}
function snapshot(room, me) {
  me = room.players.find(player => player.id === me.id) || me;
  return {
    id: room.id, title: room.title, round: room.round, revision: room.revision,
    members: room.players.map(({id, name, host, card}) => ({
      id, name, host, card, ready: !!room.actions[id], online: online(room, id)
    })),
    group:room.group ? {mode:room.group.mode,cards:room.group.cards,feedback:room.group.feedback,history:room.group.history,turn:room.group.turn,total:(room.group.mode==='saga'?saga.groupTimeline(room):groupTimeline(room)).length} : null, chapters:room.chapters || [], legendTitles:room.chapters ? chaptersFor(room).map(ch=>ch[0]) : null,
    campaign: room.campaign || null, difficulty: room.difficulty || 'standard',
    chronicle: (room.chronicle || []).filter(event => !event.player || event.player === me.id).slice(-40),
    bound: !!me.account, encounter: me.host ? room.eventDraft || null : null,
    privateNotes: me.notes || '', consultation: me.consultation || [],
    setup: !!room.setup, world: room.world || '', plan: room.plan || '',
    discussing: discussing.has(room.id),
    reviewing: reviewing.has(room.id), suggestion: room.suggestions?.find(item => item.id === me.id)?.text || '',
    settling: settling.has(room.id), aiModel, autoDelegate: !!room.autoDelegate,
    archive: room.latestArchive || null,
    messages: room.messages, me: { id: me.id, host: me.host, fatigue:room.fatigue?.[me.id] || 0, target:room.supportTargets?.[me.id] || '', posture:room.postures?.[me.id] || 'balanced', action: room.actions[me.id] || '', approach: room.approaches?.[me.id] ?? null }
  };
}
function publish(room) {
  for (const {res, me} of streams.get(room.id) || []) {
    if (res.writableLength > 512 * 1024) { res.destroy(); continue; }
    res.write('data: ' + JSON.stringify(snapshot(room, me)) + '\n\n');
  }
}
function save(room) {
  room.revision++;
  write.run(room.id, JSON.stringify(room));
  publish(room);
}
function saveRound(room, archive) {
  room.revision++;
  db.exec('BEGIN IMMEDIATE');
  try {
    insertArchive.run(room.id, archive.round, JSON.stringify(archive));
    write.run(room.id, JSON.stringify(room));
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  publish(room);
}
async function body(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) fail(415, '需要 JSON 请求');
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 32768) fail(413, '请求过长');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks)); } catch { fail(400, '请求格式错误'); }
}
function json(res, status, result) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  res.end(JSON.stringify(result));
}
function addPlayer(room, name, host, req, res) {
  const token = random();
  const player = {id: random(), name, host, account:req.account || null, key: hash(token)};
  room.players.push(player);
  save(room);
  const secure = req.socket.encrypted || process.env.ROOM_SECURE_COOKIE === '1';
  res.setHeader('Set-Cookie', cookie(room.id) + '=' + token + '; HttpOnly; SameSite=Lax; Path=/api/r/' + room.id + '; Max-Age=2592000' + (secure ? '; Secure' : ''));
  json(res, 200, snapshot(room, player));
}
export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const {method} = req;
    if (method === 'GET' && (path === '/' || /^\/r\/[a-f0-9]{36}$/.test(path))) {
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
      return res.end(html);
    }
    req.account = accountOf(req);
    if (path === '/api/account' && method === 'GET') {
      const rooms = [];
      if (req.account) for (const row of db.prepare('SELECT data FROM rooms').iterate()) {
        const room = JSON.parse(row.data);
        if (room.players.some(p=>p.account === req.account)) rooms.push({id:room.id,title:room.title});
      }
      return json(res,200,{name:req.account || '',rooms});
    }
    if (method === 'POST' && ['/api/register','/api/login','/api/logout'].includes(path)) {
      const input = await body(req);
      const flags = '; Path=/; HttpOnly; SameSite=Lax' + (process.env.ROOM_SECURE_COOKIE === '1' ? '; Secure' : '');
      if (path === '/api/logout') {
        db.prepare('DELETE FROM sessions WHERE token=?').run(hash(sessionToken(req)));
        for (const group of streams.values()) for (const client of group) if(client.session === sessionToken(req)) client.res.end();
        res.setHeader('Set-Cookie','rt_session=; Max-Age=0'+flags);
        return json(res,200,{});
      }
      const name = nickname(input.name,32,'账号').normalize('NFKC').toLowerCase();
      if (!/^[\p{L}\p{N}_-]{2,32}$/u.test(name) || typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 128) fail(400,'账号须为2–32个字母、汉字、数字或下划线、短横线；密码须为10–128字符');
      const ip=req.socket.remoteAddress || 'local';
      const now=Date.now();
      for(const [k,v] of attempts) if(v.until<=now) attempts.delete(k);
      const rate=attempts.get(ip) || {count:0,until:now+60000};
      attempts.set(ip,rate);
      if (++rate.count>20) fail(429,'尝试次数过多，请稍后再试');
      const user=db.prepare('SELECT * FROM accounts WHERE name=?').get(name);
      const salt=user?.salt || random();
      const digest=await derive(input.password,salt,64);
      if(path === '/api/register') {
        if (!db.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?)').run(name,salt,digest.toString('hex')).changes) fail(409,'账号已被使用');
      } else if(!user || !timingSafeEqual(digest,Buffer.from(user.digest,'hex'))) fail(401,'账号或密码错误');
      const token=random();
      db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token),name,now+2592000000);
      res.setHeader('Set-Cookie','rt_session='+token+'; Max-Age=2592000'+flags);
      return json(res,200,{name});
    }
    if (method === 'POST' && path === '/api/create') {
      const input = await body(req);
      if (!req.account) fail(401,'请先登录账号');
      const title = nickname(input?.title, 40, '房间名称');
      const name = nickname(input?.name, 20, '昵称');
      const room = {id: random(), title, round: 1, revision: 0, setup: true, players: [], actions: {}, messages: []};
      if(input?.preset==='saga'){
        let roster=saga.drawRoster();
        if(input.names){try{roster=saga.assignRosterNames(roster,input.names);}catch(e){fail(400,e.message);}}
        Object.assign(room,{setup:false,world:saga.premise,group:{mode:'saga',setup:roster,cards:[],feedback:[],history:[],turn:0,craft:[]}});
      }else if(input?.preset==='group') Object.assign(room,{setup:false,world:premise,group:{cards:[],feedback:[],history:[],turn:0}});
      else if (input?.preset === 'awakening') Object.assign(room,{world:awakening.world,plan:awakening.plan,campaign:{mode:'awakening',stage:0,objective:awakening.objective},chapters:[]});
      else if (input?.preset === 'legend') Object.assign(room,{world:legend.world,plan:legend.plan,campaign:{mode:'legend',stage:0,objective:legend.objective},chapters:[]});
      else if (input?.preset !== 'custom') Object.assign(room, {world:campaign.world, plan:campaign.plan, campaign:{stage:0, objective:campaign.objective}});
      return addPlayer(room, name, true, req, res);
    }
    const route = /^\/api\/r\/([a-f0-9]{36})(?:\/(join|events|chat|action|advance|settings|archive|objection|world|card|draft|discuss|start|chronicle|notes|consult|difficulty|encounter|accept|bind|remove|groupTurn|groupFeedback))?$/.exec(path);
    if (!route) fail(404, '页面不存在');
    const [, id, operation] = route;
    // Read after the request body so concurrent operations check the latest committed round.
    const input = method === 'POST' ? await body(req) : null;
    const row = read.get(id);
    if (!row) fail(404, '房间不存在');
    const room = JSON.parse(row.data);
    const token = (req.headers.cookie || '').split(';').map(item => item.trim())
      .find(item => item.startsWith(cookie(id) + '='))?.split('=')[1];
    const me = room.players.find(p => req.account && p.account === req.account) || (token && room.players.find(p => !p.account && p.key === hash(token)));
    if(operation === 'bind' && method === 'POST') {
      if(!req.account || !me || me.account) fail(409,'请在原浏览器登录账号后绑定尚未绑定的旧角色');
      me.account=req.account; save(room); return json(res,200,snapshot(room,me));
    }
    if (operation === 'join' && method === 'POST') {
      if (!req.account && !me) fail(401,'请先登录账号');
      if (me) return json(res, 200, snapshot(room, me));
      if (settling.has(id)) fail(409, '正在结算，请稍后加入');
      if (room.players.length >= 7) fail(409, '房间已满（7 人，含房主）');
      if (!room.group && room.setup === false) fail(409, '房间已开团，请使用原浏览器身份重连');
      return addPlayer(room, nickname(input?.name, 20, '昵称'), false, req, res);
    }
    if (!me) fail(401, '请先加入房间');
    if (!operation && method === 'GET') return json(res, 200, snapshot(room, me));
    if (operation === 'archive' && method === 'GET') {
      const round = Number(url.searchParams.get('round'));
      if (!Number.isSafeInteger(round) || round < 1) fail(400, '请输入有效轮次');
      const found = readArchive.get(id, round);
      if (!found) fail(404, '这一轮没有角色存档');
      return json(res, 200, JSON.parse(found.data));
    }
    if (operation === 'events' && method === 'GET') {
      res.writeHead(200, {'Content-Type':'text/event-stream', 'Cache-Control':'no-cache, no-transform', 'X-Accel-Buffering':'no'});
      if (!streams.has(id)) streams.set(id, new Set());
      const group = streams.get(id);
      const subscriber = {res, me, session:sessionToken(req)};
      const alreadyOnline = online(room, me.id);
      group.add(subscriber);
      if (alreadyOnline) res.write('data: ' + JSON.stringify(snapshot(room, me)) + '\n\n');
      else save(room);
      const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);
      res.on('close', () => {
        clearInterval(heartbeat);
        group.delete(subscriber);
        if (!group.size) streams.delete(id);
        const latest = read.get(id);
        if (latest && group.size && !online(room, me.id)) save(JSON.parse(latest.data));
      });
      return;
    }
    if (method !== 'POST') fail(405, '请求方法不支持');
    const addMessage = (type, author, text) => room.messages.push({id: random(), type, author, text, time: Date.now()});
    if(operation==='remove'){
      if(!me.host) fail(403,'仅房主可删除房间');
      if(input?.title!==room.title) fail(400,'请输入完整房名确认删除');
      if([settling,reviewing,discussing,generating].some(lock=>lock.has(id))||room.players.some(p=>consulting.has(p.id)||drafting.has(p.id))) fail(409,'请等待当前生成完成');
      db.exec('BEGIN IMMEDIATE');
      try {db.prepare('DELETE FROM archives WHERE room_id=?').run(id);db.prepare('DELETE FROM rooms WHERE id=?').run(id);db.exec('COMMIT');}
      catch(error){db.exec('ROLLBACK');throw error;}
      for(const {res:stream} of streams.get(id)||[]) stream.end('event: removed\ndata: {}\n\n');
      return json(res,200,{deleted:true});
    }
    if(room.group&&!['groupTurn','groupFeedback','chat'].includes(operation)) fail(409,'请使用剧情群聊入口');
    if(operation==='groupFeedback'||operation==='groupTurn'){
      if(!room.group) fail(409,'仅限剧情群');
      if(operation==='groupFeedback'){
        room.group.feedback.push({author:me.name,text:nickname(input?.text,1000,'反馈')});
        save(room);return json(res,200,snapshot(room,me));
      }
      if(!aiModel) fail(409,'请先配置 AI');
      if(settling.has(id)||input?.turn!==room.group.turn||room.group.turn>=(room.group.mode==='saga'?saga.groupTimeline(room):groupTimeline(room)).length) fail(409,'本幕已处理或正在生成');
      if(input?.text) addMessage('chat',me.name,nickname(input.text,1000,'群聊'));
      settling.add(id);
      try {
        save(room);
        let result;
        if(room.group.mode==='saga'){
          try{result=await saga.nextGroup(room);}
          catch(error){if(!(error instanceof StoryRuleError))throw error;result=await saga.nextGroup(room,{correction:error.message});}
        }else result=await nextGroup(room);
        const latest=JSON.parse(read.get(id).data);
        if(latest.group.mode==='saga'){
          latest.group.craft=[...(latest.group.craft||[]),result.craft].slice(-3);
          const note=result.craft.consequence;
          if(note)latest.group.relationshipNotes=[...(latest.group.relationshipNotes||[]),note].slice(-12);
        }
        latest.group.cards=result.cards;
        latest.group.timeline=result.timeline;
        latest.group.trackRings=result.trackRings;
        latest.group.history.push(result.story);
        latest.group.turn++;
        latest.messages.push({id:random(),type:'result',author:'AI GM · 第'+latest.group.turn+'幕',text:result.story,time:Date.now()});
        settling.delete(id);save(latest);return json(res,200,snapshot(latest,me));
      }catch(error){fail(502,'本幕未结算，发言已保存，可直接重试。'+error.message);}
      finally{if(settling.delete(id)) save(JSON.parse(read.get(id).data));}
    }
    if (operation === 'encounter' || operation === 'accept') {
      if (!me.host || room.setup || room.campaign?.finished || settling.has(id)) fail(409,'请房主在进行中的场景操作');
      if (operation === 'encounter') {
        if(generating.has(id)) fail(409,'事件生成中');
        generating.add(id);
        try {
          const text=await makeEncounter(room, nickname(input.theme,120,'事件主题'));
          const latest=JSON.parse(read.get(id).data);
          if(latest.round!==room.round || latest.campaign?.stage!==room.campaign?.stage || latest.campaign?.finished) fail(409,'场景已变化，请重新生成');
          latest.eventDraft={id:random(),round:room.round,stage:room.campaign?.stage ?? null,text};
          save(latest); return json(res,200,snapshot(latest,me));
        } finally {generating.delete(id);}
      }
      const draft=room.eventDraft;
      if(!draft || draft.id!==input.id || draft.round!==room.round || draft.stage!==(room.campaign?.stage ?? null)) fail(409,'草案已过期，请重新生成');
      (room.chronicle??=[]).push({kind:'event',when:'第 '+room.round+' 轮',text:draft.text,round:room.round});
      addMessage('result','场景事件',draft.text);
      delete room.eventDraft;
    } else if (operation === 'difficulty') {
      if (!me.host) fail(403, '仅房主可以调整难度');
      if (settling.has(id) || Object.keys(room.actions).length) fail(409, '请在下一轮提交行动前修改难度');
      if (!Object.hasOwn(difficulties, input?.difficulty)) fail(400, '未知难度');
      room.difficulty = input.difficulty;
    } else if (operation === 'notes') {
      if (typeof input?.text !== 'string' || input.text.length > 2000) fail(400, '札记最多 2000 字');
      me.notes = input.text;
    } else if (operation === 'consult') {
      if (!aiModel) fail(409, '请先配置 AI 主持');
      const question = nickname(input?.text, 600, '幕后问题');
      if (consulting.has(me.id)) fail(409, 'GM 正在回复你的上一条问题');
      consulting.add(me.id);
      try {
        const reply = await consultScene(room, me, question);
        const latest = JSON.parse(read.get(id).data);
        const player = latest.players.find(player => player.id === me.id);
        player.consultation = [...(player.consultation || []), {question, reply}].slice(-10);
        save(latest);
        return json(res, 200, snapshot(latest, player));
      } catch (error) { fail(502, describeAIError(error)); }
      finally { consulting.delete(me.id); }
    } else if (operation === 'chronicle') {
      if (room.setup || settling.has(id)) fail(409, '请在开团后且结算完成时记录');
      const text = nickname(input?.text, 1000, '事件经过');
      const when = nickname(input?.when, 80, '故事时间');
      const kind = input?.kind;
      if (!['event','personal','advance','ending','ring','bone'].includes(kind)) fail(400, '未知事件类型');
      if (kind !== 'personal' && !me.host) fail(403, '仅房主可确认公共事件');
      if (room.campaign?.finished && kind !== 'personal') fail(409, '战役已结束');
      if (kind === 'advance' || kind === 'ending') {
        if (Object.keys(room.actions).length) fail(409, '请先结算大家已提交的行动');
        if (!room.campaign) fail(409, '该房间没有预设战役');
        if (room.chapters) fail(409,'传奇模式随行动结算自动换幕');
        const final = room.campaign.stage === stages.length - 1;
        if (final !== (kind === 'ending')) fail(409, final ? '请提交最终结局' : '请先完成当前幕');
        if (final) room.campaign.finished = true;
        else room.campaign.stage++;
      }
      if (kind === 'ring' || kind === 'bone') {
        const player = room.players.find(player => player.id === input.player);
        if (!player?.card) fail(400, '请选择已有角色卡的玩家');
        const source = nickname(input.source, 160, '来源');
        const reward = nickname(input.reward, 160, '名称与效果');
        const slot = kind === 'ring' ? 'rings' : 'bones';
        player.card[slot] ??= [];
        if (kind === 'ring') {
          const level = input.level;
          if (!Number.isInteger(level) || level < player.card.level || level > 99 ||
            player.card[slot].length + 1 !== Math.floor((level - 1) / 10)) fail(400, '魂环须逐次突破，等级与环数须对应');
          player.card.level = level;
        }
        player.card[slot].push({source, reward, story:text, round:room.round});
      }
      (room.chronicle ??= []).push({kind, when, text, round:room.round,
        ...(kind === 'personal' ? {player:me.id} : {}),
        ...(['ring','bone'].includes(kind) ? {reward:input.reward, recipient:room.players.find(player => player.id === input.player).name} : {})});
    } else if (operation === 'draft') {
      if (!room.setup || !aiModel) fail(409, '角色卡生成需要开团准备和已配置的 AI');
      const idea = nickname(input?.idea, 600, '角色构想');
      const previous = typeof input?.previous === 'string' ? input.previous.slice(0,1200) : '';
      if (drafting.has(me.id)) fail(409, '正在生成角色卡，请稍候');
      drafting.add(me.id);
      try { return json(res, 200, await draftCard(room, previous, idea, me.id)); }
      catch (error) { fail(502, describeAIError(error)); }
      finally { drafting.delete(me.id); }
    } else if (['world', 'card', 'discuss', 'start'].includes(operation)) {
      if (!room.setup) fail(409, '开团准备已结束');
      if (discussing.has(id)) fail(409, 'GM 正在回复，请稍候');
      if (['world', 'start'].includes(operation) && !me.host) fail(403, '仅房主可以操作');
      if (operation === 'world') {
        room.world = nickname(input?.world, 4000, '世界观');
        room.plan = typeof input?.plan === 'string' && !input.plan.trim() ? '' : nickname(input?.plan, 2000, '开局约定');
      } else if (operation === 'card') {
        const {level, stats} = input || {};
        if (!Number.isInteger(level) || level < 1 || level > 99) fail(400, '魂力等级须为 1–99 的整数');
        if (!Array.isArray(stats) || stats.length !== attributes.length ||
            stats.some(value => !Number.isInteger(value) || value < 0 || value > 5) ||
            stats.reduce((sum, value) => sum + value, 0) !== 10) fail(400, '五项属性各 0–5 点，总计 10 点');
        me.card = {name: nickname(input.name, 24, '角色名'), spirit: nickname(input.spirit, 50, '武魂'),
          technique: nickname(input.technique, 200, '代表魂技或能力'), level, stats};
        if (room.campaign) {
          if (room.players.some(player => player.id !== me.id && player.card?.name === me.card.name)) fail(400, '请使用不同的角色名');
          if (room.campaign.mode === 'awakening' && level !== 10) fail(400,'觉醒模式从先天魂力10级开始');
          if (room.campaign.mode === 'legend' && level !== 30) fail(400,'传奇开局为30级双环，第三环尚待突破');
          if (!room.chapters && (level < 21 || level > 25)) fail(400, '史莱克开局魂力为 21–25 级');
          me.card.background = nickname(input.background, 800, '入学前经历');
          me.card.goal = nickname(input.goal, 300, '个人目标与牵挂');
          me.card.rings = room.campaign.mode === 'awakening' ? [] : [input.ring1,input.ring2].map((value, i) => ({
            source: '建卡经历', story: nickname(value, 400, '第 ' + (i+1) + ' 魂环的来源与经历')
          }));
        }
      } else if (operation === 'start') {
        if (!room.world || !room.plan || room.players.some(player => !player.card)) fail(409, '请确认世界观、开局约定和全员角色卡');
        if (room.campaign && room.players.some(player => !player.card.background || player.card.rings?.length !== (room.campaign.mode === 'awakening' ? 0 : 2)))
          fail(409, '请全员补齐人物背景和两个起始魂环的经历');
        room.setup = false;
        if (room.campaign) (room.chronicle ??= []).push({kind:'event', when:room.campaign.mode==='awakening'?'六岁 · 觉醒日':'开学试训日', text:room.chapters ? chaptersFor(room)[0][2] : campaign.opening, round:1});
        room.suggestions = room.players.map(player => ({id:player.id,
          text:'先根据开局约定观察局势，再考虑如何用「' + player.card.spirit + '」帮助队友。'}));
        addMessage('result', '开团约定', room.campaign ? room.plan + '\n\n' + (room.chapters ? chaptersFor(room)[0][2] : campaign.opening) : room.plan);
      } else {
        if (!aiModel) fail(409, '请先配置 AI 主持');
        const question = nickname(input?.text, 600, '剧情提问');
        discussing.add(id);
        try {
          save(room);
          let reply;
          try { reply = await discussSetup(room, me.name, question); }
          catch (error) { fail(502, describeAIError(error)); }
          const latest = JSON.parse(read.get(id).data);
          latest.messages.push({id: random(), type: 'setup', author: me.name, text: question, time: Date.now()},
            {id: random(), type: 'setup', author: 'AI GM · 开团讨论', text: reply, time: Date.now()});
          latest.messages = latest.messages.slice(-100);
          discussing.delete(id);
          save(latest);
          return json(res, 200, snapshot(latest, me));
        } finally {
          if (discussing.delete(id)) save(JSON.parse(read.get(id).data));
        }
      }
    } else if (operation === 'settings') {
      if (!me.host) fail(403, '仅房主可以设置托管');
      if (settling.has(id)) fail(409, '正在结算，请稍后修改');
      if (typeof input?.autoDelegate !== 'boolean') fail(400, '托管设置无效');
      if (input.autoDelegate && !aiModel) fail(409, '请先在服务端配置 AI');
      room.autoDelegate = input.autoDelegate;
    } else if (operation === 'objection') {
      if (room.setup) fail(409, '请先开团');
      if (!aiModel) fail(409, '请先配置 AI 主持');
      if (settling.has(id) || input?.round !== room.round) fail(409, '本轮已锁定，请在下一轮提交异议');
      if (reviewing.has(id)) fail(409, 'GM 正在处理一条异议，请稍后重试');
      const question = nickname(input?.text, 600, '异议');
      reviewing.add(id);
      try {
        save(room);
        let reply;
        try { reply = await reviewScene(room, me.name, question); }
        catch (error) { fail(502, describeAIError(error) + '，请重试异议。'); }
        const latest = JSON.parse(read.get(id).data);
        const ruling = {round:room.round, author:me.name, text:question, reply};
        latest.rulings = [...(latest.rulings || []), ruling].slice(-16);
        latest.roundRulings = [...(latest.roundRulings || []), ruling];
        latest.messages.push({id:random(), type:'objection', author:me.name + ' · 向 GM 提异议', text:question, time:Date.now()},
          {id:random(), type:'result', author:'AI GM · 即时裁定', text:reply, time:Date.now()});
        latest.messages = latest.messages.slice(-100);
        reviewing.delete(id);
        save(latest);
        return json(res, 200, snapshot(latest, me));
      } finally {
        if (reviewing.delete(id)) save(JSON.parse(read.get(id).data));
      }
    } else if (operation === 'chat') {
      addMessage('chat', me.name, nickname(input?.text, 1000, '消息'));
    } else if (operation === 'action' || operation === 'advance') {
      if (room.setup) fail(409, '请先开团');
      if (room.campaign?.finished) fail(409, '战役已结束');
      if (operation === 'advance' && !me.host) fail(403, '仅房主可以结算');
      if (operation === 'advance' && reviewing.has(id)) fail(409, '请等待 GM 完成即时裁定');
      if (input?.round !== room.round) fail(409, '本轮已结束，请查看最新轮次');
      if (settling.has(id)) fail(409, '本轮正在结算');
      if (operation === 'action') {
        const approach = input?.approach ?? null;
        if (approach !== null && (!me.card || !Number.isInteger(approach) || approach < 0 || approach >= attributes.length)) fail(400, '请选择有效的检定属性');
        const posture=input.posture || 'balanced';
        if(!['balanced','burst','assist'].includes(posture) || (posture==='burst' && approach===null)) fail(400,'爆发需要选择检定属性');
        if(posture==='assist' && (approach===null || !room.players.some(p=>p.id!==me.id && p.id===input.target && p.card))) fail(400,'协同需要选择队友和检定属性');
        (room.supportTargets??={})[me.id]=posture==='assist'?input.target:null;
        (room.postures??={})[me.id]=posture;
        room.actions[me.id] = nickname(input?.text, 600, '行动');
        room.approaches ??= {};
        room.approaches[me.id] = approach;
      }
      if(operation==='advance'||(room.chapters && !reviewing.has(id) && room.players.every(p=>room.actions[p.id]))) {
        if (room.chapters && !Object.values(room.actions).some(Boolean)) fail(409,'至少提交一项行动后再推进章节');
        const roster = room.players.map(player => ({
          card: player.card, check: checkFor(room, player),
          id: player.id, name: player.name, action: room.actions[player.id] || null,
          delegate: !!(aiModel && room.autoDelegate && !room.actions[player.id] && !online(room, player.id)),
          character: room.latestArchive?.characters.find(character => character.id === player.id) || initialCharacter(player.id)
        }));
        settling.add(id);
        try {
          save(room);
          let result;
          try {
            result = await resolveRound(room, roster);
          } catch (error) {
            fail(502, describeAIError(error) + '。本轮行动已保留。');
          }
          const latest = JSON.parse(read.get(id).data);
          const archive = {
            round: latest.round, savedAt: Date.now(), narrative: result.narrative, delegated: result.delegated,
            objections: latest.objections || [],
            rulings: latest.roundRulings || [],
            checks: roster.filter(player => player.check).map(({name, check}) => ({name, ...check})),
            characters: result.characters.map((character, index) => ({...character, name: roster[index].name}))
          };
          latest.messages.push({id: random(), type: 'result', author: aiModel ? 'AI 主持' : '系统',
            text: result.narrative, time: archive.savedAt});
          latest.messages = latest.messages.slice(-100);
          latest.latestArchive = archive;
          if(latest.chapters) {
            const stage=latest.campaign.stage;
            const legendChapters=chaptersFor(latest);
            latest.chapters.push({title:legendChapters[stage][0],text:archive.narrative,round:archive.round});
            if(stage===legendChapters.length-1) latest.campaign.finished=true;
            else {
              latest.campaign.stage++;
              latest.messages.push({id:random(),type:'result',author:legendChapters[stage+1][0],text:legendChapters[stage+1][2],time:archive.savedAt});
            }
          }
          if (latest.campaign) (latest.chronicle ??= []).push({kind:'round', when:input?.when?.slice?.(0,80) || '第 ' + latest.round + ' 轮', text:result.narrative, round:latest.round});
          latest.round++;
          latest.actions = {};
          latest.fatigue = Object.fromEntries(roster.filter(p=>p.check?.posture==='burst').map(p=>[p.id,2]));
          latest.supportTargets={}; latest.postures={}; delete latest.eventDraft;
          latest.approaches = {};
          latest.objections = [];
          latest.roundRulings = [];
          latest.suggestions = result.suggestions || [];
          settling.delete(id);
          saveRound(latest, archive);
          return json(res, 200, snapshot(latest, me));
        } finally {
          if (settling.delete(id)) save(JSON.parse(read.get(id).data));
        }
      }
    } else fail(404, '操作不存在');
    room.messages = room.messages.slice(-100);
    save(room);
    json(res, 200, snapshot(room, me));
  } catch (error) {
    if (res.headersSent || res.destroyed) return res.destroy();
    if (!error.status) console.error(error);
    json(res, error.status || 500, {error: error.status ? error.message : '服务器暂时无法处理请求'});
  }
});
server.listen(Number(process.env.PORT || 3000), process.env.ROOM_HOST || '0.0.0.0', () => {
  console.log('跑团房间已启动，端口 ' + server.address().port);
});
