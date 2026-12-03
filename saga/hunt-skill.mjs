import {catalog} from './beast-catalog.mjs';

const limits={'百年':[100,999],'千年':[1000,9999],'万年':[10000,99999]};
const bands=[[400,800],[900,1800],[2500,6000],[7000,16000],[15000,40000],[20000,50000],[30000,65000],[40000,85000],[50000,99999]];
const affinity=[
 ['暗','精神','火'],['雷','风','冰'],['精神','土','风','力量'],
 ['力量','金属','火'],['毒','植物','暗'],['生命','植物','水','光'],['暗','空间','亡灵']
];
const moves={
 暗:['隐息','影缚','夜幕'],精神:['辨念','回声','定神'],火:['引焰','熔羽','护焰'],
 雷:['引雷','霆步','霆甲'],风:['御风','风障','听风'],冰:['凝霜','冰障','寒径'],
 土:['地脉','壁垒','镇地'],力量:['蓄劲','撼岳','回力'],金属:['引锋','铁衣','折刃'],
 毒:['辨毒','锁息','解瘴'],植物:['缠枝','续根','送药'],生命:['止血','续息','生机'],
 水:['回流','润脉','水幕'],光:['澄心','照影','护光'],空间:['折距','定界','移步'],亡灵:['听冥','守魂','敛息']
};
const zones=['','星斗大森林外围','星斗大森林外围','上古遗迹','极北冰原','幽渊地底'];
export const huntSkill=[
 '服务端先定本幕的魂兽、吸收者、年限与魂技。原资料是原创扩展清单；栖息地点用于选材，若跨区，写明是临近支脉、同类迁徙或主角前往合适猎场；约定时间线的地标仍保留。',
 '按固定结果写：到达门槛 → 找到猎物并试探 → 指定角色独自完成致命一击 → 魂兽确认死亡 → 同一人吸收魂环。队友能搭救、封路或牵制，任何其他角色都不能杀死目标兽。不许转赠环。只在第七环正式开启武魂真身。',
 '同一魂师的各环可以取主属性及相容的辅助属性，辅助属性须转成该武魂的功能。魂骨稀有，按头、躯干、双臂、双腿六个部位记录，外附骨单独对待；已有部位不能重复叠加，掉落不等于已吸收，骨技不能替代环技或冲级。',
 '魂兽的招式用来设计阻力和取舍；魂技是该特征在武魂上的一种转化，范围、消耗和反制写具体。避开空泛的伤势、单纯数值升级和重复猎杀套路。没有出现固定魂骨奖励时，不新增任何魂骨；提供奖励时独立写明部位、限制和吸收决策。',
].join('\n');

export function prepareHunt(room,cards,step){
 const owner=cards.find(card=>card.id===step.id);
 const index=step.ring-1;
 const [min,max]=bands[index];
 const prior=new Set(cards.flatMap(card=>(card.rings||[]).map(ring=>ring.source)));
 const attrs=affinity[owner.id-1];
 const last=owner.rings.at(-1)?.attribute;
 const zone=zones[index]||'';
 const ranked=catalog.flatMap(([id,source,attribute,habitat,tier,trait])=>{
   const range=limits[tier.split('·')[0]];
   if(!range||!attrs.includes(attribute)||prior.has(source))return [];
   const low=Math.max(min,range[0]), high=Math.min(max,range[1]);
   if(low>high)return [];
   const score=(attribute!==last?12:0)+(habitat===zone?8:0)+(attrs.length-attrs.indexOf(attribute))*3;
   return [{source,attribute,habitat,trait,low,high,score,id}];
 }).sort((a,b)=>b.score-a.score||a.id-b.id);
 const hash=Array.from(String(room.id||'saga'),c=>c.codePointAt(0)).reduce((a,b)=>a+b,0)+owner.id*23+step.ring*193;
 const pool=ranked.filter(candidate=>candidate.score>=ranked[0].score-4);
 const {source,attribute,habitat,trait,low,high}=pool[hash%pool.length];
 const known=new Set(owner.rings.map(r=>r.skill));
 const movesForAttribute=moves[attribute];
 const move=movesForAttribute.find(name=>!known.has(owner.spirit+'·'+name))??source.slice(-2)+'式';
 return {source,attribute,habitat,trait,years:low+hash%(high-low+1),killerId:owner.id,owner:owner.name,
   skill:index===6?owner.spirit+'真身':owner.spirit+'·'+move,kill:owner.name+'亲自对'+source+'完成致命一击',
   cost:'吸收后须稳固魂力并复盘与武魂的相性'};
}
