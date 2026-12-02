const hunts=[
 [['夜羽鸦','蚀羽',580],['幽火隼','黑焰回旋',1300]],
 [['霜角蜥','雷爪',610],['鸣雷鹰','落雷追击',1450]],
 [['回声蝠','辨音',480],['石鸣龟','震弦屏障',1180]],
 [['赤脊豹','扑杀',720],['铜甲犀','破阵肩',1500]],
 [['雾纹蛇','薄瘴',530],['紫斑蛛','缠毒丝',1260]],
 [['露冠鹿','止血花瓣',490],['白露蝶','回春花雨',1100]],
 [['影獾','伏影',560],['夜行貂','暗影折步',1380]]
];
const finishes=[
 '辨出真身，趁它折返时以黑凤收走最后一线生机',
 '等它转身露出腹侧，亲自用龙爪结束猎斗',
 '借回声定准方位，以玉磬的震击完成最后一击',
 '侧身避过冲撞，用虎爪击中要害',
 '守住下风口，亲自施毒直至猎物断气',
 '亲自用猎矛刺中要害，守在旁边直到魂兽咽气',
 '借树影接近，以短刃完成最后一击'
];
const laterHunts=[
 [['暮羽鸮','暮羽袭'],['噬焰鸦','夺焰'],['冥火隼','焚影']],
 [['雷牙狼','惊雷爪'],['鸣霆蜥','贯雷'],['霜雷蛟','裂霆']],
 [['空鸣鹤','错音'],['石钟龟','镇鸣'],['回音鲸','回澜']],
 [['赤鬃狮','震爪'],['岩甲虎','碎甲'],['血纹狰','破围']],
 [['斑雾蝰','迟毒'],['青瘴蟒','锁息'],['赤冠蛇','回毒']],
 [['玉露蝶','接脉'],['月露鹿','续息'],['春泽灵鹿','群愈']],
 [['夜纹貂','潜影'],['雾影豹','折步'],['幽影狼','移踪']]
];
export function growthPlan(cards,anchor){
 const ranked=[...cards].sort((a,b)=>
   Number(b.rings?.length>=5)-Number(a.rings?.length>=5)||
   b.level-a.level||b.innate-a.innate||a.id-b.id);
 const kings=new Set(ranked.slice(0,3).map(c=>c.id));
 const stages=[[23,23],[31,27],[34,31],[37,34],[41,37],[43,40],[47,42],[53,43],[54,44],[55,45]];
 const stage=stages[anchor-3];
 return cards.map(c=>{
   const high=kings.has(c.id)||c.level>50||c.rings?.length>=5;
   const target=stage?stage[high?0:1]+(c.id%3):c.level;
   const level=Math.max(c.level,target);
   const count=Math.max(Math.floor((level-1)/10),anchor>=10?(high?5:4):0);
   const choices=[...hunts[c.id-1],...laterHunts[c.id-1].map(([source,skill],i)=>[source,skill,[3400,9300,22600][i]+c.id*47])];
   const rings=choices.slice(c.rings?.length??0,count).map(([source,skill,years])=>({
     source,skill,years,killerId:c.id,kill:finishes[c.id-1],cost:anchor===3?'猎后休整，耽搁了赴考行程':'猎后休养，错过一轮合练'
   }));
   return {id:c.id,name:c.name,level,rings};
 });
}
