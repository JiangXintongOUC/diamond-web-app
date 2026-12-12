
const roles=['全部身份','投手','捕手','一垒手','二垒手','三垒手','游击手','左外野手','中外野手','右外野手','打者','跑垒员'];
// role, outs, occupied bases bitmask, title, prompt, choices, best, explanation, ball position
const Q=[
[6,0,1,'双杀机会','你接到游击地滚球，二垒手与一垒手均已就位，时间充足。',['传二垒再传一垒','持球等待','直接传三垒'],0,'6-4-3双杀：先封杀前位跑者，再处理打者。',[119,116]],
[6,2,3,'最近的封杀','你接球，三垒手已就位且仅距6米，跑者均未到目标垒。',['必须双杀','传三垒','追赶一垒跑者'],1,'两出局只需一个出局，最近的有效封杀目标通常最稳妥。',[119,116]],
[1,0,0,'投手补位','一垒手离垒接地滚球，你没有接球任务。',['留在投手丘','补一垒','补三垒'],1,'投手补一垒，形成3-1守备配合。',[250,190]],
[2,2,7,'不死三振','第三好球挥空，球落在本垒旁，跑者开始进垒。',['宣布结束','捡球踩本垒','必须追赶跑者'],1,'两出局时不死三振适用，满垒形成封杀关系。',[180,285]],
[3,0,1,'牵制','投手合法传球给你，跑者正在返回一垒。',['踩垒','持球触杀跑者','传三垒'],1,'跑者不是被迫进垒，须在回垒前触杀。',[275,170]],
[4,0,1,'盗垒协同','已约定游击手补二垒，左打者仍可能击球。',['同时冲二垒','保持右侧守备并观察','跑向三垒'],1,'遵守补位分工，击球后根据球路调整。',[170,240]],
[5,1,7,'满垒地滚球','你在三垒旁接球，三垒跑者已接近本垒，其他跑者未到垒。目标是稳妥取得出局。',['踩三垒','必须追三垒跑者','等待'],0,'二垒跑者被迫进三垒，踩垒即可封杀。',[65,170]],
[7,1,2,'外野中继','左外野安打，二垒跑者冲本垒，你距离本垒较远，中继手已就位。',['传向本垒方向中继手','持球不动','不观察直接传二垒'],0,'中继能提高长距离传球的可控性。',[43,48]],
[8,0,1,'盗垒补防','捕手传二垒，游击手接球，你负责漏传补防。',['跑本垒','留原地','移动至二垒传球延长线后方'],2,'中外野手应防止漏传造成额外进垒。',[170,140]],
[9,0,0,'一垒漏传补防','游击手准备传一垒，你在右外野。',['向一垒后方传球延长线补防','跑三垒','原地等待'],0,'右外野手可补防一垒，限制漏传损失。',[119,116]],
[10,1,4,'两好球界外','两好球后，你击出普通未接住的界外球。',['三振','继续打席，仍两好球','保送'],1,'普通界外球不能构成第三好球，界外触击等例外。',[170,275]],
[11,1,4,'高飞牺牲打','你在三垒，队友击出深远右外野高飞球。',['立即冲本垒不回垒','保持触垒，首次触球后判断进垒','绝不能进垒'],1,'合法再触垒后，从守备员首次触球起可以进垒。',[290,35]],
[11,2,2,'两出局高飞球','你在二垒，队友击出界内高飞球，仍在空中。',['立即跑垒','等待接球','退回一垒'],0,'两出局若被接杀则半局结束，若落地则提前启动有利。',[210,30]],
[2,2,5,'双盗垒','一垒跑者启动，三垒跑者尚未启动，球队优先避免失分。',['不观察直接传二垒','持球保护本垒','放下球追赶'],1,'保护本垒是稳妥策略；假传、中继也可视情况采用。',[170,290]],
[6,0,1,'盗垒启动','约定你补二垒，投手刚释放球，跑者启动，打者尚未挥棒。',['等捕手传球再移动','准备补二垒并观察击球','无球拦截跑者'],1,'提前准备补位，击球后调整，不得无球阻挡。',[170,235]],
[2,2,5,'夹杀','你持球，三垒跑者折返，三垒手已就位且传球能先到。',['传三垒让队友踩垒','传三垒触杀并跟进补位','放弃持球'],1,'非被迫进垒须触杀，传球后继续补位。',[170,290]],
[5,2,6,'夹杀协同','你持球追向本垒的跑者，投手补本垒，另一跑者冲三垒。',['盲目转传三垒','继续逼近，适时传投手，队友监视另一跑者','踩三垒'],1,'优先控制得分威胁，避免过早传球；另一跑者由队友监视。',[110,215]],
[11,0,1,'盗垒规则','你主动盗二垒，守备员持球踩二垒但未碰你，你安全到垒。',['封杀出局','安全','必须返回一垒'],1,'主动盗垒不是被迫进垒，单纯踩垒不能使你出局。',[170,65]],
[10,0,0,'坏球挥空','投球明显偏离好球区，但你挥棒落空。',['坏球','好球','界外球'],1,'挥棒落空计好球，不论投球是否在好球区。',[170,275]],
[1,1,4,'暴投补位','捕手离开本垒追暴投，三垒跑者启动。',['补本垒准备接球','跑一垒','留投手丘'],0,'投手应补本垒，准备接捕手传球触杀。',[185,305]],
[6,1,3,'内野高飞规则','一、二垒有人，1 出局。裁判宣告内野高飞球。球无人接住，落地后判为界内球。此时如何判罚？',['打者出局，跑者不再被迫进垒','所有跑者必须进垒','打者自动上一垒'],0,'球落地，未形成接杀。裁判依据内野高飞球规则判打者出局，成为本局第 2 个出局。球仍是活球，跑者可以留在原垒，也可以自行承担风险进垒。守备方要让正在进垒的跑者出局，须持球触杀。',[125,100],'判罚结果 · 2 出局 · 球仍是活球'],
[3,1,1,'封杀关系解除','地滚球后你先踩一垒使打者出局，再传二垒。',['二垒手踩垒即可','必须触杀原一垒跑者','原跑者自动出局'],1,'后位打者先出局，原一垒跑者的被迫进垒关系解除。',[275,170]],
[4,2,5,'第三出局与得分','你在二垒触杀主动盗垒跑者前，三垒跑者已经合法触本垒。',['得分有效','第三出局必然取消得分','必须重赛'],0,'普通非封杀第三出局是时间判定；题设无其他取消得分例外。',[170,65]],
[11,1,2,'接杀后回垒','你离开二垒，外野高飞球被接杀，尚未合法再触垒。',['直接冲三垒','先返回二垒再判断进垒','自动出局'],1,'接杀后需合法再触原垒；未再触垒可能被申诉出局。',[170,35]]];

Q.push(
  [6,1,1,'看回放判罚 · 正面地滚球','一出局。观察二垒踩垒和一垒接球，守备拿到几个出局？',
    ['仅二垒封杀','完成双杀','没有出局'],1,'二垒手先踩垒封杀，转传后，一垒手在打者踩垒前接稳，完成双杀。',null,null,'replay'],
  [6,1,1,'看回放判罚 · 慢滚地球','一出局。观察一垒的脚和球谁先到，再判断打者是否安全。',
    ['打者出局，完成双杀','打者安全，仅二垒封杀','两名跑者都安全'],1,'打者先踩一垒，随后才接到转传。二垒封杀有效，本球只取得一个出局。',null,null,'slow'],
  [6,1,1,'单条件对照 · 只改来球速度','两球都一出局、一垒有人，守备同样传二垒再传一垒。只把同一球路的正面地滚球放慢，判罚怎样变化？',
    ['两球都是双杀','慢滚只封杀二垒','慢滚改判一垒出局'],1,
    '慢滚让接球和转传变晚。二垒还来得及封杀，一垒则由打者先踩垒。',null,null,'contrast']
);

const byId = id => document.getElementById(id);
const ctx = byId('field').getContext('2d');
let history = [];
try {
  const stored = JSON.parse(localStorage.getItem('diamond-v1') ?? '[]');
  if (Array.isArray(stored)) history = stored;
} catch {}
let current = -1, selected = -1, answered = false, frame, scene;

for (const [index, role] of roles.entries()) byId('role').add(new Option(role, index));

function wrongIds() {
  const latest = new Map(history.map(item => [item.id, item.ok]));
  return [...latest].filter(([, ok]) => !ok).map(([id]) => id);
}

function stats() {
  byId('total').textContent = history.length;
  byId('rate').textContent = history.length ? Math.round(100 * history.filter(item => item.ok).length / history.length) + '%' : '—';
  byId('mistakes').textContent = wrongIds().length;
  byId('profile').textContent = history.length ? '' : '尚无训练记录。';
  for (const [index, role] of roles.entries()) {
    if (!index) continue;
    const results = history.filter(item => Q[item.id]?.[0] === index);
    if (!results.length) continue;
    const row = document.createElement('p');
    row.textContent = role + ' · ' + results.filter(item => item.ok).length + '/' + results.length + ' 正确';
    byId('profile').append(row);
  }
}

function save() {
  try { localStorage.setItem('diamond-v1', JSON.stringify(history)); } catch {}
}

function draw(progress, slow = Q[current][10] === 'slow', side = '') {
  const question = Q[current];
  const outs = question[10] ? DiamondQuizAnimation.drawReplay(ctx, slow, progress, answered)
    : DiamondQuizAnimation.draw(ctx, scene, progress);
  const occupied = ['一垒', '二垒', '三垒'].filter((_, i) => scene.bases & (1 << i));
  // During an illustration, keep the setup occupancy separate from the adjudicated out count.
  const text = question[10] && !answered ? (side ? side + ' · ' : '') + '一出局 · 一垒有人'
    : progress === 1 && question[9] ? question[9]
    : outs + ' 出局 · ' + (progress === 0 ? occupied.length ? occupied.join('、') + '有人' : '空垒' : '判罚示意');
  if (byId('state').textContent !== text) byId('state').textContent = text;
}

function animate() {
  cancelAnimationFrame(frame);
  const type = Q[current][10];
  if (type) {
    const start = performance.now();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 850 : 2320;
    const total = type === 'contrast' ? duration * 2 : duration;
    const tick = stamp => {
      const elapsed = Math.min(total, stamp - start);
      const slow = type === 'slow' || (type === 'contrast' && elapsed >= duration);
      const progress = reduced ? 1 : Math.min(1, (elapsed - (type === 'contrast' && slow ? duration : 0)) / (duration - 320));
      draw(progress, slow, type === 'contrast' ? slow ? '慢滚球' : '正面球' : '');
      if (elapsed < total) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return;
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(1);
    return;
  }
  const start = performance.now();
  const duration = 920 * scene.beats.length;
  const tick = stamp => {
    const progress = Math.min(1, Math.max(0, (stamp - start) / duration));
    draw(progress);
    if (progress < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

function next(reset = false) {
  cancelAnimationFrame(frame);
  const role = Number(byId('role').value);
  const outs = byId('outs').value;
  const mode = byId('mode').value;
  const type = byId('question-type').value;
  const wrong = wrongIds();
  const choices = Q.map((_, index) => index).filter(index =>
    (!role || Q[index][0] === role) && (outs === '*' || Q[index][1] === Number(outs)) &&
    (mode !== 'review' || wrong.includes(index)) &&
    (type === 'all' || (type === 'contrast' ? Q[index][10] === 'contrast' : ['replay', 'slow'].includes(Q[index][10]))));
  current = choices.length ? choices[mode === 'random' ? Math.floor(Math.random() * choices.length)
    : reset ? 0 : (choices.indexOf(current) + 1) % choices.length] : -1;
  selected = -1;
  answered = false;
  const question = Q[current];
  byId('feedback').hidden = true;
  byId('prompt').hidden = false;
  byId('options').hidden = false;
  byId('options').replaceChildren();
  byId('submit').hidden = false;
  byId('submit').disabled = true;
  byId('next').disabled = !question;
  byId('replay-quiz').hidden = true;
  byId('view-question').hidden = !question?.[10];
  byId('view-question').textContent = question?.[10] === 'contrast' ? '播放两球' : '播放题目';
  byId('title').textContent = question?.[3] ?? '暂无匹配题目';
  byId('prompt').textContent = question?.[4] ?? '调整筛选条件或训练模式。';
  byId('tag').textContent = question ? roles[question[0]] + ' · ' + (choices.indexOf(current) + 1) + '/' + choices.length : '';
  byId('state').textContent = '';
  if (!question) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    return;
  }
  scene = question[10] ? { bases: question[2] } : DiamondQuizAnimation.setup(question);
  draw(0);
  question[5].forEach((label, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', 'false');
    button.onclick = () => {
      selected = index;
      for (const [position, option] of [...byId('options').children].entries()) {
        option.setAttribute('aria-pressed', String(position === selected));
      }
      byId('submit').disabled = false;
    };
    byId('options').append(button);
  });
}

byId('submit').onclick = () => {
  if (answered || selected < 0 || current < 0) return;
  answered = true;
  const question = Q[current];
  const ok = selected === question[6];
  history.push({ id: current, ok });
  save();
  stats();
  byId('options').hidden = true;
  byId('prompt').hidden = true;
  byId('submit').hidden = true;
  byId('feedback').hidden = false;
  const correct = ok ? '判断正确。' : '正确选择是「' + question[5][question[6]] + '」。';
  byId('feedback').textContent = correct + question[7];
  byId('view-question').hidden = true;
  byId('replay-quiz').hidden = false;
  byId('replay-quiz').focus({ preventScroll: true });
  animate();
};
byId('view-question').onclick = animate;
byId('replay-quiz').onclick = animate;
byId('next').onclick = () => next();
byId('open-settings').onclick = () => byId('quiz-settings').showModal();
for (const id of ['role', 'outs', 'mode', 'question-type']) byId(id).onchange = () => next(true);
byId('reset').onclick = () => {
  if (!confirm('清空本设备全部训练记录？')) return;
  history = [];
  save();
  stats();
  next(true);
};
stats();
next(true);
