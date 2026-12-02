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
'大赛决赛与落幕：结算与七怪的竞争、七人个人代价与阵营选择。三人50–59级、各仅一块魂骨，四人40–49级。大赛后搜骨只留伏笔。'];
const rules='普通猎环多数结伴，少数专属机缘单独承担；第一环均单人。五十级前仅少数血脉者可能有传承骨，有意志侵蚀或排斥。首块猎杀骨仅三名冲五十者可冒险获得。毒素、冻损、诅咒不会升级自愈。七宝琉璃宗不出场。保留全部已发生事实。';
const fields=['现代身份与短板','外貌性格与标签','家庭与故乡','武魂能力与克制','修炼与反噬','隐藏天赋','阵营与成长'];
function string(v,max=1500){if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('字段缺失或过长');return v.trim();}
export async function nextGroup(room){
 const {cards,turn}=room.group;
 const initial=!cards.length;
 const legacy=room.world?.includes('11岁觉醒') && !initial;
 const oldBeats=['','七人11岁时各自在当地完成觉醒，写出天赋差距、反噬和代价。','各自单独取得第一魂环，交代来源、危险、选择和后遗症。'];
 const scene=legacy ? oldBeats[turn] || beats[turn] : beats[turn];
 const schema=initial?'输出 {story,cards:[{name,spirit,innate,profile:{'+fields.join(',')+'},location,status}]}。profile 每项均为字符串；按给定出身和分工顺序。innate 为7至10的整数，至少两个10。status 写当前目标和状态，先天值是设定档案，故事结束时已完成觉醒，先天魂力就是当前魂力，本幕未获魂环。':'输出 {story,updates:[{id,level,location,status}]}。七人全部更新，status 为截至本章的完整现状（伤势、反噬、目标、魂环及魂骨来源数量），继承旧状态。level 为当前已觉醒魂力整数。';
 const data=parseObject(await askModel([{role:'system',content:[legacy ? room.world : premise,rules,schema,'已有档案的旧房沿用原时间线。新房第二幕魂力最多十级，第三幕须达到十级并各自取得第一魂环。大赛前冲级之前控制增长，不能提前凑齐魂王；从冲级幕开始必须固定三人50至59级，四人40至49级，魂力不倒退。七个出身和七个分工按照对应槽位不可交换。每张卡写出武魂品级、属性、专属能力、压制对象与被克制点。仅输出有效JSON。story 用中文分段写成本幕完整经历，回应群聊与反馈并推进到指定节点。不得代替玩家改写过去。'].join('\n')},{role:'user',content:JSON.stringify({本幕:scene,出身:origins,分工:roles,档案:cards,前情:room.group.history.map(s=>s.slice(-450)),最近群聊:room.messages.slice(-22),近期反馈:room.group.feedback.slice(-8)})}],150000));
 const story=string(data.story,5000);
 let result;
 if(initial){
 if(data.cards?.length!==7)throw Error('需要七张人物卡');
 result=data.cards.map((c,i)=>({id:i+1,origin:origins[i],role:roles[i],name:string(c.name,32),spirit:string(c.spirit,80),innate:c.innate,profile:Object.fromEntries(fields.map(k=>[k,string(c.profile?.[k])])),location:string(c.location),status:string(c.status),level:c.innate}));
 for(const field of ['name','spirit','location'])if(new Set(result.map(c=>c[field])).size!==7)throw Error('姓名、武魂或起始地点重复');
 if(result.some(c=>!Number.isInteger(c.innate)||c.innate<7||c.innate>10)||result.filter(c=>c.innate===10).length<2)throw Error('先天魂力配比错误');
 }else{
 if(data.updates?.length!==7)throw Error('人物更新不完整');
 result=cards.map(c=>{const u=data.updates.find(x=>x.id===c.id);if(!u||!Number.isInteger(u.level)||u.level<Math.max(c.level,c.innate)||u.level>59||(turn===1&&(legacy ? u.level!==c.innate : u.level>10)))throw Error('魂力更新有误');return {...c,level:u.level,location:string(u.location),status:string(u.status)};});
 if(turn>=10&&(result.filter(c=>c.level>=50).length!==3||result.some(c=>c.level<40)))throw Error('大赛阵容须为三魂王四魂宗');
 }
 return {story,cards:result};
}
