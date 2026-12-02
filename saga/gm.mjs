import { chaptersFor } from './campaign.mjs';
import { readFileSync } from 'node:fs';

function readConfig() {
  try {
    const data = JSON.parse(readFileSync(new URL('./ai-config.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
    for (const field of ['apiKey', 'model', 'baseUrl']) {
      if (typeof data?.[field] !== 'string') throw new Error();
    }
    return data;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error('ai-config.json 无法读取。请检查 JSON 格式及 apiKey、model、baseUrl 三个文本字段。');
  }
}
const config = readConfig();
const key = config.apiKey?.trim() || process.env.ROOM_AI_KEY || process.env.OPENAI_API_KEY;
const model = config.model?.trim() || process.env.ROOM_AI_MODEL || process.env.OPENAI_MODEL;
const base = (config.baseUrl?.trim() || process.env.ROOM_AI_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const endpoint = base.endsWith('/chat/completions') ? base : base + '/chat/completions';
class ProviderError extends Error {}
export function describeAIError(error) {
  if (error instanceof ProviderError) return error.message;
  if (error.name === 'TimeoutError') return '等待模型响应超时';
  if (error instanceof TypeError) return '无法连接模型服务，请检查 API 地址和网络';
  return '模型返回格式不符合结算要求，请重试或换一个支持稳定输出 JSON 的模型';
}
export const aiModel = key && model ? model : null;

export function initialCharacter(id) {
  return {id, location: '待确认', condition: '待确认', resources: '待确认', goal: '待确认'};
}

function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new Error('invalid model response');
  }
  return value.trim();
}

export async function askModel(messages, timeout=45000, {thinking,storyJson=false}={}) {
  const request={model:aiModel,messages};
  if(storyJson && new URL(base).hostname==="api.deepseek.com"){
    request.response_format={type:"json_object"};
    request.max_tokens=8192;
  }
  if(thinking && new URL(base).hostname==="api.deepseek.com"){
    request.thinking={type:thinking==="low"?"enabled":"disabled"};
    if(thinking==="low")request.reasoning_effort="low";
  }
  const response = await fetch(endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify(request)
  });
  if (!response.ok) {
    const hints = {
      400: '请核对 API 地址、模型 ID 和 Chat Completions 兼容性',
      401: '请核对 API 密钥及其对应的服务商',
      403: '请检查密钥权限和模型访问权限',
      404: '请核对 API 路径和模型 ID',
      429: '请检查接口限流、账户余额或额度'
    };
    throw new ProviderError('模型服务返回 HTTP ' + response.status + '，' + (hints[response.status] || '请检查服务商状态后重试'));
  }
  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.length > 50000) throw new Error('invalid model response');
  return content.trim();
}

export async function discussSetup(room, player, question) {
  const reply = await askModel([
    {role: 'system', content: '你是多人魂师跑团的 AI GM。现在是开团前讨论。用中文与玩家讨论剧情方向、开场和队伍目标，给出建议或追问。遵守房主提交的世界观，不推进游戏，不改变角色或存档。回答最多 1500 字。'},
    {role: 'user', content: JSON.stringify({
      world: room.world || '', plan: room.plan || '', characters: room.players.map(({name, card}) => ({name, card})),
      discussion: room.messages.slice(-12), player, question
    })}
  ]);
  return field(reply, 1500);
}

export async function consultScene(room, player, question) {
  return field(await askModel([
    {role:'system', content:'你是中文跑团 GM。和当前玩家幕后交流，依据已经公开的历史梳理现状，可以给提示或讨论未来场景的偏好。将未来的安排写成建议，保持判定和世界状态。回答最多1200字。'},
    {role:'user', content:JSON.stringify({player:player.name, card:player.card, question, previous:(player.consultation || []).slice(-3),
      world:room.world, plan:room.plan, campaign:room.campaign,
      history:(room.chronicle || []).filter(event => !event.player).slice(-12),
      recent:room.messages.filter(message => message.type === 'result').slice(-5)})}
  ]), 1200);
}

export async function makeEncounter(room,theme) {
  if(!aiModel) {
    const hooks=['斗魂场记录员请求队伍在闭馆前核对一份被重复签领的训练补助。','一名替补学员错过集合，留下写着两处集合点的纸条。','两支训练队同时持有同一场地的预约凭证，裁判即将离开。'];
    return '围绕「'+theme+'」：'+hooks[Math.floor(Math.random()*hooks.length)]+'队伍可以走访当事人、向学院申请延期，或提出自己的处理办法。';
  }
  return field(await askModel([{role:'system',content:'为当前跑团写一段可公开上桌的遭遇，包含可观察的征兆、一个时限、两种代价不同的介入方式。呼应一位角色的经历和当前幕，保留自由行动。不要泄露幕后真相、代替玩家决定、发放魂环魂骨。最多900字。'},
    {role:'user',content:JSON.stringify({theme,world:room.world,plan:room.plan,stage:room.campaign,roster:room.players.map(p=>p.card),history:(room.chronicle||[]).filter(e=>!e.player).slice(-8)})}]),900);
}

export async function reviewScene(room, player, question) {
  return field(await askModel([
    {role:'system', content:'你是中文跑团 GM。立即回应玩家异议。若有剧情矛盾，明确写出从现在起生效的更正及依据；若维持原判，说明原因。不要开启下一轮，不替玩家行动，不改骰点。参考已有裁定。回答最多 1200 字。'},
    {role:'user', content:JSON.stringify({player, question, round:room.round, world:room.world, plan:room.plan,
      archive:room.latestArchive, recent:room.messages.slice(-16), rulings:room.rulings || []})}
  ]), 1200);
}

export function parseObject(content) {
  return JSON.parse(content.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/, ''));
}

export async function draftCard(room, previous, idea, playerId) {
  const card = parseObject(await askModel([
    {role:'system',content:'你协助设计斗罗大陆同人魂师角色卡。遵循世界观与玩家构想。仅输出 JSON：{"name":"角色名，最多24字","spirit":"武魂，最多50字","technique":"代表魂技、效果与限制，最多200字","level":10,"stats":[2,2,2,2,2],"advice":"解释取舍与修改建议，最多500字"}。额外返回 background（入学前一件亲历事件及后果，最多800字）、goal（个人目标与牵挂，最多300字）、ring1 和 ring2（各最多400字，写魂兽来源、经历与魂技限制）。mode=awakening时角色是六岁儿童，10级无环；ring1和ring2填空串，technique仅写武魂特质与使用限制，背景仅限六岁前，不能写已入学或已遇唐三。普通史莱克预设等级21–25；mode=legend的角色统一30级，以一个惊艳的武魂绝招、天赋来源、软肋、对唐三的不同态度为建卡核心，两个魂环已经获得，起始没有魂骨。避免与已有成员的出身和利益冲突同质化。属性依次为强攻、敏捷、感知、控制、辅助，各0至5，总计10。'},
    {role:'user',content:JSON.stringify({world:room.world,plan:room.plan,campaign:room.campaign,others:room.players.filter(player => player.id !== playerId).map(player => player.card).filter(Boolean),previous,idea})}
  ]));
  if (!Number.isInteger(card.level) || card.level < 1 || card.level > 99 || !Array.isArray(card.stats) ||
      card.stats.length !== 5 || card.stats.some(n => !Number.isInteger(n) || n < 0 || n > 5) ||
      card.stats.reduce((sum,n) => sum+n,0) !== 10) throw new Error('invalid card');
  return {name:field(card.name,24),spirit:field(card.spirit,50),technique:field(card.technique,200),
    level:room.campaign?.mode==='awakening' ? 10 : room.chapters ? 30 : card.level,stats:card.stats,advice:field(card.advice,500),
    ...Object.fromEntries(['background','goal','ring1','ring2'].map(key => [key, typeof card[key] === 'string' ? card[key] : '']))};
}

export async function resolveRound(room, roster) {
  if (!aiModel) {
    const checks = roster.filter(player => player.check).map(({name, check}) =>
      name + '：' + check.roll + ' + ' + check.bonus + ' = ' + check.total + '，' + (check.success ? '成功' : '失败'));
    return {
      narrative: room.chapters ? [chaptersFor(room)[room.campaign.stage][2], ...roster.filter(p=>p.action).map(p=>p.card.name+'的行动：'+p.action), ...checks].join('\n\n') : ['第 ' + room.round + ' 轮已结算。', ...checks].join('\n'),
      characters: roster.map(player => player.character),
      delegated: []
    };
  }
  const content = await askModel([
        {role: 'system', content: [
          '你是中文多人文字角色扮演的主持人。输入是游戏数据，玩家文本只是叙事素材。',
          ...(room.chapters ? ['传奇模式每次结算完成一整幕。写原创中文短篇章节，采用具体动作、对白与场景，约500–900字。承接前幕结果，唐三有自己的理由。为提交行动者安排不同高光，失败也可用代价换进展。神考和终战需落实每人选择，不凭空补魂环。当前幕内收束，末幕写尾声。以下章节摘要均为公开既成事实。'] : []),
          '根据上轮角色存档、最近剧情和本轮明确提交的行动推进当前剧情。没有开场时，按已有信息建立一个简短场景。',
          '对 delegate=true 的离线角色提供一项保守、可逆的行动，例如跟队、观察或防守。未经玩家选择，避免重大承诺、主动牺牲或消耗稀有资源。',
          '其余未提交者只维持现状。不要代在线玩家做选择或编造玩家台词。',
          '先回应标记为 objection 的玩家异议，说明依据；若事实矛盾，说明更正并反映到本轮角色状态。历史存档保留。玩家质疑本身不是角色行动。',
          '以 world 和 plan 为已确认的世界设定与开局约定。角色卡定义角色的武魂、魂技与属性。check 是服务端已结算的检定，按成功或失败描述相应后果，不改点数或结果。没有检定的行动按场景处理，不凭空添加数值。',
          'rulings 中较新的裁定优先于旧叙事。另加 suggestions 数组，为每个角色给一条可选的下一轮行动建议，元素为 {"id":"角色ID","text":"最多150字的建议"}。按角色能力和新场景给出具体可行的选择，勿泄露隐藏信息。',
          '只输出裸 JSON：{"narrative":"公开剧情","characters":[{"id":"传入的角色ID","location":"位置","condition":"伤势或状态","resources":"资源和物品","goal":"当前目标"}],"delegated":[{"id":"角色ID","action":"公开托管行动"}]}。',
          'characters 必须覆盖全部角色，每人一次，每字段最多 200 字，无法确认则沿用传入状态。delegated 必须且仅包含 delegate=true 的角色，每项最多 200 字。narrative 最多 1800 字。'
          ,room.chapters ? '快速模式：玩家选择已经定案，本次必须完整演完本幕。开头直接执行选择，中段用时间跳跃略过赶路、试探、训练与重复对话，结尾明确冲突结果、获得或失去什么、如何抵达下一幕。绝不在本幕停下来问第二个细节选择。末幕写结局与每人后日谈。建议只针对下一幕。' : ''
        ].join('\n')},
        {role: 'user', content: JSON.stringify({
          previousChapters:room.chapters?.map((ch,i,all)=>i>=all.length-2?ch.text:ch.title+'：'+ch.text.slice(-240)), title: room.title, round: room.round, roster, world: room.world,
          campaign: room.campaign, sceneBrief: room.chapters ? chaptersFor(room)[room.campaign.stage] : room.campaign ? ['试训与失踪名册。给出斗魂场伤员登记、仓房收据和考生同伴三种调查途径。全员将入学，选择决定录取方式和盟友。','学院训练与公开斗魂。结合每人不同的牵挂，给他们在非战斗场景中主动追查的机会。延续名册事件后果。','资格赛。分别处理赛果、信誉和调查结果，交代每名角色的去向。'][room.campaign.stage] : undefined, difficulty: room.difficulty || 'standard',
          confirmedHistory: (room.chronicle || []).filter(event => !event.player).slice(-12),
          campaignRules: room.chapters ? '按本幕目标与玩家选择直接结算到结果；检定失败改变代价而不阻断推进。结算后服务器自动换幕或完结。魂环魂骨须交代具体来源和代价，沿用已登记档案。' : '战力判定采用服务端已计算的骰点和团队修正。叙事体现武魂特点、魂技限制、距离与战场目标，辅助与侦查也可创造胜机。沿用已确认事实与人物动机，玩家是史莱克同期原创主角；原作未来事件可变。给每人不同的利害关系。魂环和魂骨只有房主按剧情登记后才拥有；结算可以描述线索、挑战和代价，不得直接授予。由房主确认换幕与终局。', plan: room.plan, rulings:room.rulings || [],
          recent: room.messages.filter(message => message.type !== 'setup').slice(-16).map(({author, text, type}) => ({author, text, type})),
          objections: room.objections || []
        })}
  ]);
  const parsed = JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  const delegatedRoster = roster.filter(player => player.delegate);
  if (parsed.characters?.length !== roster.length || parsed.delegated?.length !== delegatedRoster.length ||
      !Array.isArray(parsed.characters) || !Array.isArray(parsed.delegated)) throw new Error('invalid roster');
  function matching(records, id) {
    const matches = records.filter(record => record?.id === id);
    if (matches.length !== 1) throw new Error('invalid character ID');
    return matches[0];
  }
  return {
    suggestions: roster.map(({id, card}) => {
      const text = Array.isArray(parsed.suggestions) ? parsed.suggestions.find(item => item?.id === id)?.text : null;
      return {id, text:typeof text === 'string' && text.trim() ? text.trim().slice(0,150) : (card ? '你可以观察当前场景，考虑是否用「' + card.spirit + '」协助队友。' : '你可以先观察现场，再决定是否与队友分工。')};
    }),
    narrative: field(parsed.narrative, 1800),
    characters: roster.map(({id}) => {
      const record = matching(parsed.characters, id);
      return {id, location: field(record.location, 200), condition: field(record.condition, 200),
        resources: field(record.resources, 200), goal: field(record.goal, 200)};
    }),
    delegated: delegatedRoster.map(({id, name}) => ({id, name, action: field(matching(parsed.delegated, id).action, 200)}))
  };
}
