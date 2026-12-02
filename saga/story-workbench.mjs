import {premise,timelineSkill} from './timeline-skill.mjs';
import {StoryRuleError,checkWorldText} from './world-skill.mjs';
import {storyText} from './story-fields.mjs';
import {askModel} from './gm.mjs';

export function editChapter(group,{chapter,original,text}){
  if(!Number.isInteger(chapter)||chapter<1||chapter>group.history.length)throw new StoryRuleError('找不到这一幕。');
  const index=chapter-1;
  if(group.history[index]!==original)throw new StoryRuleError('这一幕已被修改，请按最新正文重新编辑。');
  const revised=storyText(text,'修改后的正文',7500);
  checkWorldText(revised);
  if(revised===original)return group;
  const history=group.history.slice();
  history[index]=revised;
  const revision=(group.revisions??[]).filter(i=>i!==index);
  return {...group,history,revisions:[...revision,index].slice(-3),craft:[]};
}

export function setDirection(group,notes){
  if(typeof notes==='string'&&!notes.trim())return {...group,direction:''};
  return {...group,direction:storyText(notes,'下一幕修正说明',2000)};
}

export async function discussStory(group,question,next,thinking){
  const text=storyText(question,'给 GM 的问题',1000);
  const reply=await askModel([
    {role:'system',content:premise+' '+timelineSkill+' 你是《七人同行》的 GM。和玩家讨论当前剧情、指出矛盾或提出两种具体走法。给出可执行的修正要点，保留玩家已经编辑的正文和当前规则。不要生成下一幕，不要擅自修改存档。中文答复，最多 1200 字。'},
    {role:'user',content:JSON.stringify({问题:text,人物:group.cards,近期剧情:group.history.slice(-2),已修订前文:(group.revisions??[]).map(i=>({第几幕:i+1,正文:group.history[i]})),本幕方向:group.direction,下一幕:next?.text,近期讨论:(group.gmDiscussion??[]).slice(-3)})}
  ],120000,{thinking});
  return {question:text,reply:storyText(reply,'GM 回复',3000)};
}
