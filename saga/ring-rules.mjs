import {StoryRuleError} from './world-skill.mjs';
import {storyText} from './story-fields.mjs';

const bands=[[400,800],[900,1800],[2500,6000],[7000,16000],[15000,40000],[20000,50000],[30000,65000],[40000,85000],[50000,100000]];
export const ringGenerationSkill='第一魂环至少 400 年，正好 400 年也可以；优先写与武魂和战术契合的 400 年以上首环。没有越级情节时，第一环推荐 400–800 年。越级吸收仍须有具体依据和代价。';
export const ringRanges=bands.map(([min,max],i)=>'第 '+(i+1)+' 环 '+min+'–'+max+' 年').join('、');

export function readNewRing(ring,index,character){
  const label='角色「'+character.name+'」第 '+(index+1)+' 环';
  const band=bands[index];
  if(!band)throw new StoryRuleError(label+'没有可用的年限区间，本篇最多记录九环。');
  const [min,max]=band;
  const years=ring?.years;
  const range='常规区间 '+min+'–'+max+' 年';
  if(!Number.isSafeInteger(years)||years<1)throw new StoryRuleError(label+'的年限应为正整数（收到 '+(years??'未填写')+'；'+range+'）。');
  if(index===0&&years<min)throw new StoryRuleError(label+'实际 '+years+' 年，首环至少 '+min+' 年，低于下限 '+(min-years)+' 年。');
  let overLimit;
  if(years>max){
    const detail=label+'实际 '+years+' 年，'+range+'，超出上限 '+(years-max)+' 年。';
    if(typeof ring.overLimit!=='string'||!ring.overLimit.trim()||typeof ring.cost!=='string'||!ring.cost.trim()){
      throw new StoryRuleError(detail+'越级吸收须填写超限依据和实际代价，并在正文写出过程。');
    }
    overLimit=storyText(ring.overLimit,detail+'越级吸收依据',300);
  }
  if(String(ring.killerId)!==String(character.id))throw new StoryRuleError(label+'的吸收者编号为 '+character.id+'，最后一击编号为 '+(ring.killerId??'未填写')+'。只有击杀者可以吸收。');
  return {
    years,killerId:character.id,kill:storyText(ring.kill,label+'的最后一击经过',300),
    source:storyText(ring.source,label+'的来源',150),
    skill:storyText(ring.skill,label+'的魂技',150),
    cost:storyText(ring.cost,label+'的代价',150),
    ...(overLimit?{overLimit}:{})
  };
}
