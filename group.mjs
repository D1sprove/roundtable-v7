import { askModel, parseObject } from './gm.mjs';
const origins=['昊天宗旁系','蓝电霸王龙嫡系','武魂殿隐秘后裔','天斗皇室隐脉','远古封号斗罗遗孤','边境流浪孤魂师（原创）','上古变异武魂隐世遗脉（原创）'];
const roles=['力量系','控制系','敏攻系','强攻系','辅助系','治疗系','特殊系'];
export const premise='生成七位现代男生穿越斗罗大陆1的完整人物设定，全员六岁，故事从各自的武魂觉醒仪式开始，分散在斗罗大陆各个不同地域，开局互不相识。全员高阶武魂，多个先天满魂力。五个原著关联身世、两个原创，不含七宝琉璃宗。武魂可双生、极品变异、本体、极致、正统传承或可控特殊武魂，强度越高反噬越重。力量、控制、敏攻、强攻、辅助、治疗、特殊各一人。每人有独立外貌气质、性格标签、现代身份特长短板、具体地域和家庭经历、武魂品级属性、专属能力变异优势克制、修炼体系、隐藏体质与金手指、阵营、成长弧与长线潜力。七人心智成熟，各有主动性。设定贴合斗罗一，本房采用六岁觉醒及提纲指定秘境的同人时间线。';
export const beats=[
'从六岁武魂觉醒仪式直接开场：七人还没有见过彼此，在各自的地区完成觉醒、测出先天魂力，第一次察觉武魂缺陷。简短交代出身，本幕没有魂环。',
'觉醒后的独立修炼：根据天赋和反噬写出七人的不同进展与瓶颈，为第一次猎环埋下因果。尚未获取魂环，魂力最多练到十级。',
'六岁觉醒后至十二岁入学前，七人先后独自取得第一魂环；各自达到十级才猎环，交代来源、危险、选择和后遗症。',
'12岁同期考入史莱克，另组七人队。弗兰德、玉小刚、赵无极管控资源；理智疏远唐三，以赛场与资源竞争。',
'星斗大森林组队猎魂，遭遇天青牛蟒与泰坦巨猿威压，一人取得错位魂环并留下隐患。',
'冰火两仪眼团队共闯，独孤博介入，一人获得仙草并永久承受冰火毒素。',
'杀戮之都只允许一人亲历，杀戮使者与试炼留下长期杀念侵蚀；其余六人另有进展。',
'死亡峡谷全队抵御怨念，一人继承机缘，付出折寿代价。',
'乾坤问情谷全员受心魔拷问，穿越秘密暴露，团队关系产生裂痕。',
'极北之地远征，极北三凶兽的威胁限制行动，一人获极致属性魂环并留下永久冻损。',
'大赛前冲级：按此前机缘选三名魂王，四人魂宗。写三次突破和首块魂骨的出处与代价。已有传承骨者勿重复加骨。',
'大赛预选与晋级：三魂王四魂宗，魂宗用战术决定胜负，至少一场战术落败或重伤。各势力关注，七怪成为竞争对手。',
'大赛决赛与落幕：结算与七怪的竞争、七人个人代价与阵营选择。三名魂王各仅一块魂骨，四名魂宗各有自己的赛场贡献。大赛后搜骨只留伏笔。'];
// Every required milestone has a reserved slot. A bridge cannot replace one.
const extras={
  3:'入学后的首次正式对抗：七人以配合赢下一项训练资源，也因唐三队的反制暴露战术弱点。',
  9:'远征归来的队内合练：用新的魂技解决团队裂痕，并决定接下来的参赛分工。',
  11:'淘汰赛：用一场完整的高压对局决出决赛资格，交代下一场的阵容代价。'
};
export function groupTimeline(room){
  if(room.group.timeline) return room.group.timeline;
  const legacy=room.world?.includes('11岁觉醒')&&room.group.cards.length;
  return beats.flatMap((text,anchor)=>{
    if(legacy&&anchor===1) text='七人11岁时各自在当地完成觉醒，写出天赋差距、反噬和代价。';
    if(legacy&&anchor===2) text='各自单独取得第一魂环，交代来源、危险、选择和后遗症。';
    return room.group.turn===0&&extras[anchor]&&anchor<beats.length-1
      ?[{anchor,text},{bridge:true,text:extras[anchor]}]:[{anchor,text}];
  });
}
function reviseTimeline(timeline,turn,change){
  const next=timeline[turn+1];
  if(!change||!next||next.anchor===beats.length-1)return timeline;
  const revised=timeline.slice();
  if(change.kind==='remove'&&next.bridge)revised.splice(turn+1,1);
  else if(typeof change.text==='string'&&change.text.trim()&&change.text.length<=240){
    const bridge={bridge:true,text:change.text.trim()};
    if(change.kind==='rewrite') revised[turn+1]=next.bridge?bridge:{...next,consequence:bridge.text};
    if(change.kind==='insert'&&timeline[turn].anchor>=3&&!next.bridge&&!timeline[turn].bridge&&timeline.length<20)revised.splice(turn+1,0,bridge);
  }
  return revised;
}
const rules='普通猎环多数结伴，少数专属机缘单独承担；第一环均单人。五十级前仅少数血脉者可能有传承骨，有意志侵蚀或排斥。首块猎杀骨仅三名冲五十者可冒险获得。毒素、冻损、诅咒不会升级自愈。七宝琉璃宗不出场。保留全部已发生事实。';
const proseGuide = [
  'story 是给玩家读的中文连载小说正文。场景可以迅速推进，但关键选择要有一场看得见的戏。每幕挑一个决定走向的瞬间细写，其余赶路、训练、疗伤和时间跨度用一两句转场。开头直接落到人物做的事、正在承担的风险或一句有来由的话。常规幕约600–1000字，七人觉醒、入学和决赛可适当展开。以情节写完为准。正文不加设定条目、角色轮报、战报小结或下回预告。',
  '选一到两位当幕关键人物作有限视角。读者只能知道他们眼下所见、所闻和推断；分散开局切换地点时用空行和具体地点或动作区分。七人轮流获得主角视角。根据已有角色卡区分他们的观察习惯、决定、说话方式和避讳；允许误会、沉默和分歧，避免七个人轮流发言表态。给对白一个当下目的，让潜台词留在动作和反应里。',
  '战斗写清谁在什么位置、用什么办法改变了局势、代价落在谁身上；只写进入当下因果链的魂技和数字。伤势和失去的东西通过行为体现。删掉万能四字词、套路惊叹、夸张比喻和旁白代替读者感动的句子，少用“空气仿佛凝固”“嘴角勾起”“他深知”“命运的齿轮”。用一个可辨认的细节收尾，并给下一节点留下明确的行动方向。',
  '写法示例（示例独立于本房，不可复用人物、动作或措辞）：\n他把左手藏进袖管，拿右手去系护腕。绳头从齿间滑下来两次。\n“你刚才说能打三场。”\n“是能打。”他把护腕递过去，“你先替我系上。”\n示例只用来展示动作、代价和对白如何同时推动情节。'
].join('\n');
const fields=['现代身份与短板','外貌性格与标签','家庭与故乡','武魂能力与克制','修炼与反噬','隐藏天赋','阵营与成长'];
function string(v,max=1500){if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('字段缺失或过长');return v.trim();}
export async function nextGroup(room){
 const {cards,turn}=room.group;
 const initial=!cards.length;
 const legacy=room.world?.includes('11岁觉醒') && !initial;
 const timeline=groupTimeline(room);
 const {anchor,text:scene,consequence}=timeline[turn];
 const tracked=room.group.trackRings || initial;
 const schema=initial?'输出 {story,cards:[{name,spirit,innate,profile:{'+fields.join(',')+'},location,status}]}。profile 每项均为字符串；按给定出身和分工顺序。innate 为7至10的整数，至少两个10。status 写当前目标和状态，先天值是设定档案，故事结束时已完成觉醒，先天魂力就是当前魂力，本幕未获魂环。':'输出 {story,updates:[{id,level,location,status}]}。七人全部更新，status 为截至本章的完整现状（伤势、反噬、目标、魂环及魂骨来源数量），继承旧状态。level 为当前已觉醒魂力整数。';
 const progression=anchor===2?'第一环必须在本幕拿到，结算等级10–19。':anchor===3?'入学时至少23级，至少两环。':anchor===10||anchor===11?'固定三名魂王（53–59级）、四名魂宗（43–49级）。':anchor===12?'收官三名魂王（55–59级）、四名魂宗（45–49级）。':'';
 const data=parseObject(await askModel([{role:'system',content:[legacy ? room.world : premise,rules,schema,progression,proseGuide,'节奏要求：首段承接群聊决定，直接行动。用蒙太奇或明确时间跳跃略过准备、路途和重复交谈。每次必须结算本幕目标，交代胜负、成长或代价，然后以一个通向下一主线节点的结果结束。群聊建议改变解决方式、代价或去向；单纯闲聊不能拖住主线。只有决定产生未了结且影响后续主线的因果时，才可用可选 timelineChange:{kind:insert|rewrite|remove,text} 提议增删改紧接的过渡幕，或用 rewrite 补充下一主线节点的参加者、因果或对手。text 写可结算事件和完成条件。主线原目标仍必须结算。严禁用来延长当前节点。比赛落幕即完结。不得在 story 中公开时间线或修改说明。',tracked&&!initial?'每项 updates 同时提供 rings，数组只包含本幕新增魂环。每项 {years:整数,source:来源,skill:魂技,cost:代价}。优先高血脉、稀有变异或极致属性魂兽，魂技与武魂路线要紧密配合。适配优先且高于常规：第一环450–800年、第二环900–1800年、第三环2500–6000年、第四环7000–16000年、第五环15000–40000年。高年限须有适配和代价，不直接给魂骨。魂环数量随等级自然增加，每跨过一个十级门槛后继续升级前须获得该环。未超过整十级可停在门槛。':'','已有档案的旧房沿用原时间线。新房第二幕魂力最多十级，第三幕须达到十级并各自取得第一魂环。允许通过时间跳跃体现修炼、猎魂和实战积累，等级不倒退；冲级与赛事按给定目标区间。七个出身和七个分工按照对应槽位不可交换。每张卡写出武魂品级、属性、专属能力、压制对象与被克制点。仅输出有效JSON。story 用中文分段写成本幕完整经历，回应群聊与反馈并推进到指定节点。不得代替玩家改写过去。'].join('\n')},{role:'user',content:JSON.stringify({本幕:scene,节点:anchor,延续的后果:consequence,剩余计划:timeline.slice(turn+1),出身:origins,分工:roles,档案:cards,前情:room.group.history.map((s,i,history)=>i===history.length-1?s:s.slice(-450)),最近群聊:room.messages.slice(-22),近期反馈:room.group.feedback.slice(-8)})}],150000));
 const story=string(data.story,5000);
 let result;
 if(initial){
 if(data.cards?.length!==7)throw Error('需要七张人物卡');
 result=data.cards.map((c,i)=>({id:i+1,origin:origins[i],role:roles[i],name:string(c.name,32),spirit:string(c.spirit,80),innate:c.innate,profile:Object.fromEntries(fields.map(k=>[k,string(c.profile?.[k])])),location:string(c.location),status:string(c.status),level:c.innate,rings:[]}));
 for(const field of ['name','spirit','location'])if(new Set(result.map(c=>c[field])).size!==7)throw Error('姓名、武魂或起始地点重复');
 if(result.some(c=>!Number.isInteger(c.innate)||c.innate<7||c.innate>10)||result.filter(c=>c.innate===10).length<2)throw Error('先天魂力配比错误');
 }else{
 if(data.updates?.length!==7)throw Error('人物更新不完整');
 result=cards.map(c=>{const u=data.updates.find(x=>x.id===c.id);if(!u||!Number.isInteger(u.level)||u.level<Math.max(c.level,c.innate)||u.level>59||(anchor===1&&(legacy ? u.level!==c.innate : u.level>10)))throw Error('魂力更新有误');const rings=c.rings||[];
 if(tracked){
  if(!Array.isArray(u.rings))throw Error('魂环更新缺失');
  const bands=[[450,800],[900,1800],[2500,6000],[7000,16000],[15000,40000]];
  for(const [i,r] of u.rings.entries()){
   const band=bands[rings.length+i];
   if(!band||!Number.isInteger(r?.years)||r.years<band[0]||r.years>band[1])throw Error('魂环年限超出区间');
  }
  const count=rings.length+u.rings.length;
  if(count<Math.floor((u.level-1)/10)||count>Math.floor(u.level/10)||(anchor===2&&count!==1)||(anchor===3&&count<2))throw Error('魂环数量与魂力阶段不一致');
 }
 return {...c,level:u.level,location:string(u.location),status:string(u.status),rings:tracked?[...rings,...u.rings.map(r=>({years:r.years,source:string(r.source,150),skill:string(r.skill,150),cost:string(r.cost,150)}))]:rings};});
 if(anchor===2&&tracked&&result.some(c=>c.level<10))throw Error('猎取首环前须达到十级');
 if(anchor===3&&tracked&&result.some(c=>c.level<23))throw Error('入学魂力须达到23级');
 if(anchor>=10&&(result.filter(c=>c.level>=50).length!==3||result.some(c=>c.level<(anchor===12?45:43)||(c.level>=50&&c.level<(anchor===12?55:53)))))throw Error('大赛阵容须为三魂王四魂宗');
 }
 return {story,cards:result,trackRings:tracked,timeline:reviseTimeline(timeline,turn,data.timelineChange)};
}
