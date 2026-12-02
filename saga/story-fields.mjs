import {StoryRuleError} from './world-skill.mjs';

export function storyText(value,label,max=3000){
  if(typeof value!=='string'||!value.trim()){
    throw new StoryRuleError(label+'缺失或为空，应该是一段文字。');
  }
  const text=value.trim();
  if(text.length>max){
    throw new StoryRuleError(label+'过长（'+text.length+' 字符，上限 '+max+'）。');
  }
  return text;
}

export function characterUpdates(cards,updates){
  if(updates===undefined)return new Map();
  if(!Array.isArray(updates)||updates.length>cards.length)throw new StoryRuleError('人物更新须为数组，每位角色最多一条。');
  const byId=new Map(cards.map(card=>[String(card.id),card]));
  const patches=new Map();
  for(const update of updates){
    const id=String(update?.id);
    const card=byId.get(id);
    if(!card)throw new StoryRuleError('人物更新包含未知或缺失的角色编号。');
    if(patches.has(id))throw new StoryRuleError('角色「'+card.name+'」被重复更新。');
    patches.set(id,update);
  }
  return patches;
}
