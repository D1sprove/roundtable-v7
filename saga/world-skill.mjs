import {readFileSync} from 'node:fs';

export class StoryRuleError extends Error {}

export const worldSkill=readFileSync(new URL('./world-skill.md',import.meta.url),'utf8');

// Detect an explicit, local equation between an under-ten value and a full innate score.
const underTen='[一二三四五六七八九零〇0-9]';
const level='(?<![十百千万一二三四五六七八九零〇0-9])'+underTen+'\\s*级';
const separator='[\\s，,。；;：:！!？?、“”‘’"（）()、—]*';
const reported='(?:[\\p{Script=Han}]{1,12}(?:说|道|喊|开口|报出|声音[紧沉轻颤哑低高一][\\p{Script=Han}]{0,4})了?'+separator+')?';
const badFull=RegExp(level+separator+reported+'(?:就是|即是|是|竟是|这可是|这就是|这叫)?\\s*先天满魂力','u');
const reversed=RegExp('先天满魂力(?:\\s*(?:只有|为|是|才|：|:|（|\\())?\\s*'+level,'u');

export function checkWorldText(...texts){
  for(const text of texts){
    if(typeof text!=='string')continue;
    const normalized=text.normalize('NFKC').replace(/\s*\n\s*/g,'\n');
    const mismatch=normalized.split('\n').some(line=>badFull.test(line)||reversed.test(line));
    if(mismatch)throw new StoryRuleError('世界观校验失败：先天满魂力必须是觉醒时十级，九级及以下不能写成先天满魂力。');
  }
}
