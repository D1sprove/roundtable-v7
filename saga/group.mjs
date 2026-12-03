import {huntSkill,prepareHunt} from './hunt-skill.mjs';
import {presetRoster} from './preset.mjs';
import {entry,bonds,premise,timelineSkill,campaignTimeline} from './timeline-skill.mjs';
import {readNewRing,ringRanges,ringGenerationSkill} from './ring-rules.mjs';
import {storyText} from './story-fields.mjs';
import {checkNewNames} from './naming-skill.mjs';
import {worldSkill,checkWorldText,StoryRuleError} from './world-skill.mjs';
import {writingSkill,readCraft} from './writing-skill.mjs';
import {askModel,parseObject} from './gm.mjs';
export {premise};
export const groupTimeline=room=>campaignTimeline(room.group);
export const drawRoster=()=>presetRoster().map((c,i)=>({...c,background:c.background+' '+bonds[i],entryLevel:entry[i]}));
export function assignRosterNames(roster,names){
 if(!Array.isArray(names)||names.length!==7)throw new StoryRuleError('请填写七个名字。');
 const named=roster.map((c,i)=>({...c,name:storyText(names[i],'姓名',3)}));
 checkNewNames(named.map(c=>({...c,spirit:''})),named.map(c=>c.ending));
 if(new Set(names).size!==7)throw new StoryRuleError('姓名重复。');
 return named;
}
function initialCards(roster){
 return roster.map((c,i)=>({...c,id:i+1,level:c.innate,rings:[],profile:{身世:c.background},status:'六岁觉醒'}));
}
function target(card,step){
 if(step.entry)return entry[card.id-1];
 if(step.id!==card.id)return card.level;
 if(step.ring===1)return card.id===2?19:12+card.id%4;
 if(step.ring===2)return card.id===2?22:entry[card.id-1];
 if(step.ring===8)return 85;
 return step.ring*10+1+card.id%3;
}
export async function nextGroup(room,{thinking='off',correction}={}){
 const g=room.group, timeline=groupTimeline(room), step=timeline[g.turn];
 const cards=g.cards.length?g.cards:initialCards(g.setup);
 const hunt=step.ring?prepareHunt(room,cards,step):null;
 const fate=cards.map(c=>({id:c.id,name:c.name,level:target(c,step),新增环:c.id===step.id?step.ring:null}));
 const messages=[{role:'system',content:[premise,timelineSkill,worldSkill,ringGenerationSkill,ringRanges,huntSkill,
 '把人物关系写进选择与行动。每幕挑与本幕冲突有关的两三人，交代谁愿意托付、谁把话咽回去、谁为之前的失信做了补偿；留一点相处的松弛和幽默。同一段关系在后续用行为兑现。沿用人物卡中的羁绊。',
 writingSkill(step.ring?2:g.turn===0?0:3,g.turn,g.craft||[],g.history),
 '每场给读者一个先前值得期待、此刻实在兑现的结果。对手聪明且真的调整策略；允许主角在擅长的领域痛快拿下，不必刚赢就昏倒。群戏让控制、治疗或侦察的决定改变胜负。赢来的东西要在下一幕还能用。以正式姓名称呼角色。',
 '输出 JSON 对象 {story,updates?,craft?}。story 最多7500字符。craft.consequence 优先记下本幕兑现或欠下的具体约定、信任变化及关联人。updates 为可选数组，每项 {id,location?,status?}。魂环与魂骨由本幕计划结算。猎魂正文须明确写出计划中的魂兽、指定吸收者亲手击杀，以及随后由同一人吸环，只推进本幕。只有战后归宿才全书完结。'].join('\n')},
 {role:'user',content:JSON.stringify({当前节点:step,固定猎魂结果:hunt??undefined,随后:timeline.slice(g.turn+1,g.turn+3),本幕结算:fate,人物卡:cards,关系前情:g.relationshipNotes||[],最近正文:g.history.slice(-2),前文回顾:g.history.slice(0,-2).map(t=>t.slice(-140)),最近玩家发言:(room.messages||[]).filter(m=>m.type==="chat").slice(-24),玩家反馈:g.feedback.slice(-12),玩家方向:g.direction,修正:correction,最近讨论:g.gmDiscussion?.slice(-2)})}];
 let data;
 for(let attempt=0;attempt<2;attempt++){
   const reply=await askModel(messages,240000,{thinking,storyJson:true});
   try{data=parseObject(reply);break;}catch(e){if(!(e instanceof SyntaxError))throw e;if(attempt)throw new StoryRuleError('模型两次未返回完整 JSON。');messages.push({role:'user',content:'请重写同一幕，缩短正文并返回完整 JSON。'});}
 }
 const story=storyText(data?.story,'本幕正文',7500);
 checkWorldText(story);
 if(hunt){
   const owner=cards.find(c=>c.id===hunt.killerId);
   if(!story.includes(hunt.source)||!story.includes(owner.name))throw new StoryRuleError('请在正文写清 '+owner.name+' 独自击杀 '+hunt.source+' 并吸收第 '+step.ring+' 环。');
   for(const other of cards.filter(c=>c.id!==owner.id)){
     if(story.split(/[。！？；\n]/u).some(line=>{
       const start=line.indexOf(other.name);
       if(start<0)return false;
       const after=line.slice(start+other.name.length);
       return /^(?:亲手)?(?:完成|打出|补上|落下)(?:了)?(?:最后一击|致命一击)/u.test(after);
     }))throw new StoryRuleError('正文把最后一击交给了 '+other.name+'。请重写为 '+owner.name+' 独自完成致命一击，再吸收魂环。');
   }
 }
 // Only the first usable patch per character contributes optional appearance information.
 const updates = Array.isArray(data.updates)?data.updates:[];
 const patches=new Map();
 for(const patch of updates){
   const id=String(patch?.id);
   if(cards.some(card=>String(card.id)===id)&&!patches.has(id))patches.set(id,patch);
 }
 const result=cards.map(c=>{
   const patch=patches.get(String(c.id))||{};
   let rings=c.rings;
   if(c.id===step.id){
     if(rings.length!==step.ring-1)throw new StoryRuleError('存档魂环与当前猎魂节点不一致。');
     const ring=readNewRing(hunt,rings.length,c);
     rings=[...rings,{...ring,attribute:hunt.attribute,habitat:hunt.habitat}];
   }
   const status=typeof patch.status==='string'&&patch.status.trim()?patch.status.trim().slice(0,500):c.status;
   checkWorldText(status);
   return {...c,level:target(c,step),rings,status,location:typeof patch.location==='string'&&patch.location.trim()?patch.location.trim().slice(0,150):step.place&&(!step.id||step.id===c.id)&&step.place!=='故土'?step.place:c.location};
 });
 return {story,cards:result,trackRings:true,craft:readCraft(data.craft),timeline};
}
