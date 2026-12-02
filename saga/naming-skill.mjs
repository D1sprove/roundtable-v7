import {randomInt} from 'node:crypto';
import {StoryRuleError} from './world-skill.mjs';

export class NameRuleError extends StoryRuleError {}

const endings=['毅','然','凯','劼','荣','炜','天'];
export function shuffle(values){
  const shuffled=[...values];
  for(let i=shuffled.length-1;i>0;i--){
    const j=randomInt(i+1);
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  return shuffled;
}

export const drawNameEndings=()=>shuffle(endings);

export const familySurnames=new Map([['昊天宗旁系','唐'],['蓝电霸王龙嫡系','玉'],['天斗皇室隐脉','雪']]);
const stockNames=/铁蛋|狗剩|二狗|狗蛋|石头|铁柱|二柱|丫丫/;

export const namingSkill=[
  '命名优先级：新建的七名主角必须用三字正式全名，形式为单字姓＋两字名。玩家已按抽签结果确认七个三字全名，每个尾字只用一次。按已定名角色原样使用姓名，不再为主角起名。',
  '昊天锤只给有昊天宗血脉的唐姓角色；昊天宗旁系姓唐。蓝电霸王龙嫡系及蓝电霸王龙传承姓玉，本作天斗皇室隐脉姓雪。其余角色按已经确定的家庭、领养关系或血脉定姓，家庭档案中给出由来。平民也可以有好听的姓名，无须按职业、出身地或贫穷程度硬取字。不要因为住在碎石镇就一律姓石。',
  '有剧情分量的原创配角也给自然的正式姓名，避免用石头、铁蛋、二柱、丫丫等通用小名顶替。与主角同家的亲属应遵循该家族姓氏，除非剧情已经交代例外。仅露一次面的旁人可以只写称呼，如王执事或邻居；需要反复登场的人给能记住的名字。别把七个人都取成同一套玄、霄、辰式组合。配角没有固定尾字要求。',
  '示例只说明结构：唐承荣、玉清毅。实际尾字完全以本局的分配为准。正式姓名和家人称呼可以不同，但正文、档案与后续登场始终指向同一人。续写旧存档直接沿用已有姓名，命名校验只约束新开局。'
].join('\n');

export function checkNewNames(cards,assignedEndings){
  for(const [i,card] of cards.entries()){
    const ending=assignedEndings[i];
    if(!/^\p{Script=Han}{3}$/u.test(card.name)||!card.name.endsWith(ending)||stockNames.test(card.name)){
      throw new NameRuleError('第 '+(i+1)+' 名主角「'+card.name+'」须用三字正式姓名（单字姓＋两字名），末字为「'+ending+'」。');
    }
    const hammer=card.spirit.includes('昊天锤');
    const spiritSurname=hammer?'唐':card.spirit.includes('蓝电霸王龙')?'玉':null;
    const originSurname=familySurnames.get(card.origin);
    if((hammer&&card.origin!=='昊天宗旁系')||(spiritSurname&&!card.name.startsWith(spiritSurname))||(originSurname&&!card.name.startsWith(originSurname))){
      throw new NameRuleError('角色「'+card.name+'」的姓氏必须符合「'+card.origin+'」与「'+card.spirit+'」所对应的家族传承。');
    }
  }
}
