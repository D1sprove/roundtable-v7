const samples={
  opening:'登记的人念到他的名字，门外就有人走了。他没回头。早上出门前，姐姐说要在这儿等他；她不等了，那多半是有人先把家里的事告诉了她。',
  training:'他等那头木偶摆完第三次才出手。老师喊停，过来摸了摸木偶肩上的印子。\n“谁教你的？”\n“上回打偏以后，我就知道它会往哪边躲了。”',
  hunt:'他原想在树后等第二次冲撞，谁知那兽绕过去，顶的是树根。树一歪，他终于看见了那条找了一早上的旧伤。刚才还够高的树杈，已经擦到了他的肩。',
  rivalry:'“名额只有一个。”\n她把药布推到他面前。“我知道。腿抬起来。”\n他的手还压着报名纸，半天没动。“你练了三个月。”\n“所以我知道他们先打哪儿。”她把布折窄了些，又说，“名字自己填，别等我替你写。”',
  match:'他挡下第一击，故意慢了一步。等对方把控场魂技交出来，他才朝队友抬了一下手。前两场谁都笑他那招撑不过半息。今天，只要半息。'
};

function sampleFor(anchor,turn){
  if(anchor===0)return samples.opening;
  if(anchor===1)return samples.training;
  if(anchor===2||anchor===4||anchor===5||anchor===7||anchor===9)return samples.hunt;
  if(anchor>=10)return samples.match;
  return turn%2?samples.rivalry:samples.training;
}

function recentEndings(chapters){
  return chapters.slice(-3).map(chapter=>chapter.trim().split(/\n\s*\n/).at(-1).slice(-150)).filter(Boolean).join('\n');
}

export function writingSkill(anchor,turn,history,chapters=[]){
  const prior=history.slice(-3).map(m=>[m.viewpoint,m.conflict,m.resolution,m.image,m.consequence].filter(Boolean).join(' / ')).filter(Boolean).join('\n');
  const focus=anchor===0
    ? '开篇从指定的本地六岁孩子的处境切入，用他熟悉的东西写觉醒如何改变一个愿望或关系。其他人等到自己的剧情再展开。'
    : anchor===1
      ? '训练略写重复过程。选一次有结果的尝试，兑现前文约定的考验；如果改期，在场面里给出缘由。'
      : anchor===2
        ? '猎环写清主角怎么拿下最后一击、吸收时发生了什么。随后给新魂技一次具体用处。未参与本场猎魂的人可留到后面结算。'
        : '兑现本幕的主要事件。对手有自己的打算，队友有自己的办法。结果要改变一件后续要做的事。';
  const endings=recentEndings(chapters);
  return [
    focus,
    '动笔前从上一幕挑一个读者在等的结果：谁想赢什么，上次为什么没拿到？跳到能做决定的时刻。训练中失败的动作要在真正有输赢时兑现，升级要写同一件事升级前后有什么差别。猎环的收益首次使用时要改变局势。',
    '对手会观察、会改阵、也肯付代价。角色凭已知能力拿下胜负。允许擅长的人漂亮碾过，不必每次赢完都受训或昏倒。让独处的人也有爽点：终于能开价、拒绝或自主选择导师。用实际权利、资源、承诺或关系的变化把赢来的东西带到下一幕。',
    '群像按行动接力，一个决定改变另一个人的选择。让治疗、控制和侦察也左右结局。最近已写藏招反杀就换成主动叫阵、旧诺兑现、让强敌主动让步。兑现后允许人物停下来高兴或同伴间开玩笑；删除替读者宣布他终于证明了自己的句子。',
    '正文用自然白话。叙述贴着当前视角的人；他会先注意到什么由经验和当下的事决定。用看得见、听得见或能改变判断的细节。具体不等于多：可以只写地图上那个画错的转弯、主角迟了一拍的动作；天气、指节发白和心跳不用每场都写。',
    '给句子松紧和轻重。能顺口连下去的观察不硬切成一串短句，紧要处才让动作落得快。允许直说必要的信息，尤其是转场、年岁和动作因果。对白让人物做事：试探、搪塞、打岔、让条件。给不同人物不同的称呼和回话方式，不让他们都擅长讲道理。读者从动作能读出的情绪，无需旁白紧接着解说。',
    '一幕可以有两三场相扣的戏，每场落实一个可见的结果。例行修炼和赶路简写，突破、猎环和战斗可以展开。一次胜利最好由已有的技能、约定或判断促成。给不同场景不同的余味：可以停在一个刚变了意味的物件、一句实际改变关系的话，或后果本身。平静收尾也是一种选择。',
    '交稿前对收尾做一次轻修：圈出已经由画面交代、却又被旁白说一遍的那句；如果删掉后因果仍清楚，就删。警惕用“很普通，却……”这类对称句收拾余味，把伏笔解释成暗示，或给每个动作加一句人生感悟。需要新信息时，写人物当下才察觉的变化。不要为了避开某个词就硬换同义词。',
    '本幕短例，只参考技法，不照搬：'+sampleFor(anchor,turn),
    '最近各幕的创作记录：\n'+(prior||'暂无'),
    endings?'最近各幕的实际末段。承接事实和仍有效的伏笔；避免复用同一种句型、意象或最后一句的功能。\n'+endings:'',
    'JSON 顶层可加 craft:{viewpoint,conflict,resolution,image,consequence}，都是短字符串；consequence 只记下一幕可能用到的具体后果。'
  ].filter(Boolean).join('\n');
}

export function readCraft(craft){
  return Object.fromEntries(['viewpoint','conflict','resolution','image','consequence'].map(key=>[key,typeof craft?.[key]==='string'?craft[key].trim().slice(0,120):'']));
}
