import {presetRoster} from './preset.mjs';
import {entry,bonds,premise,timelineSkill,scenes} from './timeline-skill.mjs';
import {readNewRing,ringRanges,ringGenerationSkill} from './ring-rules.mjs';
import {storyText,characterUpdates} from './story-fields.mjs';
import {checkNewNames} from './naming-skill.mjs';
import {worldSkill,checkWorldText,StoryRuleError} from './world-skill.mjs';
import {writingSkill,readCraft} from './writing-skill.mjs';
import {askModel,parseObject} from './gm.mjs';
export {premise};
export const groupTimeline=()=>scenes;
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
 const g=room.group,step=scenes[g.turn];
 const cards=g.cards.length?g.cards:initialCards(g.setup);
 const fate=cards.map(c=>({id:c.id,name:c.name,level:target(c,step),新增环:c.id===step.id?step.ring:null}));
 const messages=[{role:'system',content:[premise,timelineSkill,worldSkill,ringGenerationSkill,ringRanges,
 writingSkill(step.ring?2:g.turn===0?0:3,g.turn,g.craft||[],g.history),
 '每场给读者一个先前值得期待、此刻实在兑现的结果。对手聪明且真的调整策略；允许主角在擅长的领域痛快拿下，不必刚赢就昏倒。群戏让控制、治疗或侦察的决定改变胜负。赢来的东西要在下一幕还能用。以正式姓名称呼角色。',
 '输出 JSON 对象 {story,updates?,ring?,craft?}。story 最多7500字符。updates 为可选数组，每项 {id,location?,status?}。猎环幕必须返回单个 ring 对象，含 years 整数、source 魂兽、skill 魂技、cost 代价、killerId 本幕主角编号、kill 亲手致命一击经过，超限时另填 overLimit。第七环魂技包含“真身”。正文和记录一致，先到门槛、亲手击杀、随后吸收。只写本幕，只有最后战后归宿才全书完结。'].join('\n')},
 {role:'user',content:JSON.stringify({当前节点:step,随后:scenes.slice(g.turn+1,g.turn+3),本幕结算:fate,人物卡:cards,最近正文:g.history.slice(-2),前文回顾:g.history.slice(0,-2).map(t=>t.slice(-140)),最近玩家发言:(room.messages||[]).filter(m=>m.type==="chat").slice(-24),玩家反馈:g.feedback.slice(-12),玩家方向:g.direction,修正:correction,最近讨论:g.gmDiscussion?.slice(-2)})}];
 let data;
 for(let attempt=0;attempt<2;attempt++){
   const reply=await askModel(messages,240000,{thinking,storyJson:true});
   try{data=parseObject(reply);break;}catch(e){if(!(e instanceof SyntaxError))throw e;if(attempt)throw new StoryRuleError('模型两次未返回完整 JSON。');messages.push({role:'user',content:'请重写同一幕，缩短正文并返回完整 JSON。'});}
 }
 const story=storyText(data?.story,'本幕正文',7500);
 checkWorldText(story);
 const patches=characterUpdates(cards,data.updates);
 const result=cards.map(c=>{
   const patch=patches.get(String(c.id))||{};
   let rings=c.rings;
   if(c.id===step.id){
     if(rings.length!==step.ring-1)throw new StoryRuleError('存档魂环与当前猎魂节点不一致。');
     const ring=readNewRing(data.ring,rings.length,c);
     if(step.ring===7&&!ring.skill.includes('真身'))throw new StoryRuleError('第七环请记录武魂真身。');
     rings=[...rings,ring];
   }
   const status=patch.status?storyText(patch.status,'角色近况'):c.status;
   checkWorldText(status);
   return {...c,level:target(c,step),rings,status,location:patch.location?storyText(patch.location,'地点'):step.place&&(!step.id||step.id===c.id)&&step.place!=='故土'?step.place:c.location};
 });
 return {story,cards:result,trackRings:true,craft:readCraft(data.craft),timeline:scenes};
}
