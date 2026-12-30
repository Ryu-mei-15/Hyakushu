import { poems } from './poems.js';
import { draw, Quiz, summarize } from './quiz.js';
import { Karuta } from './karuta.js';
import { mastered as isMastered, priority, LEARNING } from './learning.js';
import { StudyStorage } from './storage.js';

const normalize=s=>s.replaceAll(" ","").replaceAll("を","お").replaceAll("ゐ","い").replaceAll("ゑ","え").replaceAll("ぢ","じ").replaceAll("づ","ず");
let storage;
try { storage = window.localStorage; } catch {}
const study = new StudyStorage(storage);
const stats = poem => study.records[poem.id];
const mastered = poem => isMastered(stats(poem));
let page = 'quiz', scope = 'all', flashScope = 'all', flipped = false, flashP = null;
let search = '', filter = 'all', flashCount = 0;
let settings = {count: 10, prompt: 'key', order: 'priority', repeat: false};
let quiz = null, result = null, focusIds = null;
let karuta = null, karutaResult = null;
let quizLog = null, karutaLog = null, flashLog = null;
const karutaSettings = {count:10, prompt:'full', preview:false};
const main = document.getElementById('main'), nav = document.getElementById('nav');
const isWeak = p => !mastered(p) && (stats(p).wrong > 0 || stats(p).skip > 0 || stats(p).touches > 0);
function pool(range) {
  return poems.filter(p => range === 'all' || (range === 'weak' ? isWeak(p) :
    range === 'new' ? !(stats(p).lastStudied || stats(p).right || stats(p).wrong || stats(p).skip) : p.keyLength === Number(range)));
}
const weight = p => priority(stats(p));
function pickFlash(previous) {
  const candidates = pool(flashScope);
  return draw(candidates.length > 1 ? candidates.filter(p => p !== previous) : candidates, weight);
}
const tabs = [['quiz','爆速クイズ'],['flash','暗記カード'],['karuta','実戦かるた'],
  ['list','100首一覧'],['review','苦手札'],['history','学習記録']];
function switchPage(destination) {
  if (destination === page) return;
  if (quiz || karuta) {
    const completed = quizLog?.status === 'complete';
    if (!completed && !confirm('練習を途中で終了しますか？ 確定した回答は保存されます。')) return;
    if (quiz) finishQuiz(!completed, false);
    else finishKaruta(true, false);
  }
  if (flashLog) {
    study.close(flashLog, 'complete');
    flashLog = null;
  }
  page = destination;
  if (page === 'flash') {
    if (!flashP) flashP = pickFlash();
    flashCount = 0;
  }
  render();
}
nav.innerHTML = tabs.map(([id,label]) => `<button type="button" data-page="${id}">${label}</button>`).join('');
nav.onclick = event => {
  const button = event.target.closest('[data-page]');
  if (button) switchPage(button.dataset.page);
};
function renderNav() {
  const activePage = {result:'quiz', karutaResult:'karuta'}[page] ?? page;
  for (const button of nav.querySelectorAll('button')) {
    const active = button.dataset.page === activePage;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}
const notice = document.getElementById('storage-notice');
function updateStorageNotice() {
  notice.textContent = [
    study.failed ? 'この端末に保存できていません。' : '',
    study.corrupt ? '読み込めない学習記録があります。確認できる記録を表示しています。' : ''
  ].filter(Boolean).join(' ');
  notice.hidden = !notice.textContent;
}
window.addEventListener('storage', event => {
  if (event.storageArea !== storage) return;
  study.synchronize(event.key, event.newValue);
  updateStorageNotice();
  if (page === 'history') renderHistory();
});
function statHtml() {
  const n = poems.filter(mastered).length;
  const right = poems.reduce((sum,p) => sum + stats(p).right, 0);
  const wrong = poems.reduce((sum,p) => sum + stats(p).wrong + stats(p).skip, 0);
  const rate = right + wrong ? Math.round(right / (right + wrong) * 100) : '—';
  const recorded = page === 'flash' ? flashCount : quiz?.answers.length ?? 0;
  return `<div class="stats">
    <div class="stat"><span class="stat-label">習得した札</span><b>${n}</b><small> / 100首</small><div class="meter"><span style="width:${n}%"></span></div></div>
    <div class="stat"><span class="stat-label">累計正答率</span><b>${rate}</b>${rate === '—' ? '' : '<small> %</small>'}</div>
    <div class="stat"><span class="stat-label">今回の回答数</span><b>${recorded}</b><small> 問</small></div></div>`;
}
function scopeHTML(value = scope){return '<select id="scope" aria-label="出題範囲">'+[['all','全100首'],['1','1字決まり・7首'],['2','2字決まり・42首'],['3','3字決まり・37首'],['4','4字決まり'],['5','5字決まり'],['6','6字決まり'],['weak','苦手札'],['new','未学習']].map(([v,t])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+t+'</option>').join('')+'</select>'}
const side=()=>'<aside class="panel side"><h2>最短で覚えるコツ</h2><div class="group"><strong>まずは「むすめふさほせ」</strong><p>最初の一音で札が決まる7首から始めよう。</p><div class="keys">'+[...'むすめふさほせ'].map(k=>'<span>'+k+'</span>').join('')+'</div><button class="secondary" id="startEasy">1字決まりを練習</button></div><div class="group"><strong>似た札をセットで覚える</strong><p>「わたのはらや」と「わたのはらこ」など、最後の一字の違いに注目。</p></div><div class="group"><strong>3回連続正解で習得</strong><p>苦手な札は出やすくなる。忘れた札は習得から外れて復習対象に戻る。</p></div></aside>';
function intro(title,sub){return '<div class="intro"><div><h1>'+title+'</h1><p class="sub">'+sub+'</p></div></div>'}
const byId = id => document.getElementById(id);
const promptHTML = (poem, prompt, footer) => `
  <div class="question" id="question" tabindex="-1">
    <small>${prompt === 'key' ? '決まり字' : '上の句'}</small>
    <div class="verse ${prompt === 'full' ? 'full' : ''}">${prompt === 'key' ? poem.key : poem.upper}</div>
    <small>${footer}</small>
  </div>`;
const choose = (id, label, options, current) => `<label>${label}
  <select id="${id}">${options.map(([value, title]) =>
    `<option value="${value}" ${value === current ? 'selected' : ''}>${title}</option>`).join('')}</select></label>`;
const detailButton = p => `<button class="plain" type="button" data-detail="${p.id}">歌の詳細</button>`;
const detail = document.createElement('dialog');
detail.className = 'poem-detail';
detail.setAttribute('aria-labelledby', 'detail-title');
document.body.append(detail);
function openDetail(poem, source) {
  detail.innerHTML = `<h2 id="detail-title">第${poem.id}首 · ${poem.author}</h2>
    <p class="tag">${poem.key} · ${poem.keyLength}字決まり</p>
    ${poem.keyReading ? `<p class="sub">競技での読み ${poem.keyReading}</p>` : ''}
    <div class="detail-verse"><p>${poem.upper}</p><p>${poem.lower}</p></div>
    <h3>現代語訳</h3><p>${poem.meaning}</p>
    <h3>暗記のヒント</h3><p>${poem.mnemonic}</p>
    <form method="dialog" class="controls">
      <button class="primary" autofocus>閉じる</button>
      ${source ? '<button type="button" class="secondary" id="detail-flash">暗記カードで練習</button>' : ''}
    </form>`;
  if (source) byId('detail-flash').onclick = () => {
    detail.close();
    flashP = poem;
    flipped = false;
    page = 'flash';
    render();
    byId('flip').focus();
  };
  detail.showModal();
}
main.addEventListener('click', event => {
  const button = event.target.closest('[data-detail]');
  if (button) openDetail(poems[Number(button.dataset.detail) - 1]);
});
const seconds = time => time === null ? '—' : `${(time / 1000).toFixed(2)}秒`;
function quickRecallHTML(answers) {
  const timed = answers.filter(answer => answer.outcome === 'right' && Number.isFinite(answer.elapsedMs));
  const fast = timed.filter(answer => answer.elapsedMs < LEARNING.slowMs).length;
  return `<div><dt>${LEARNING.slowMs / 1000}秒未満の正解 / 計時した正解</dt>
    <dd>${timed.length ? `${fast} / ${timed.length}` : '—'}</dd></div>`;
}
function startQuiz() {
  const candidates = focusIds ? poems.filter(p => focusIds.includes(p.id)) : pool(scope);
  if (!candidates.length) return;
  quiz = new Quiz(candidates, poems, {...settings, scope, focusIds}, weight);
  quizLog = study.begin('quiz', {...quiz.settings, total:quiz.total}, quiz.startedAt);
  page = 'quiz';
  render();
  byId('question').focus({preventScroll:true});
}
function renderQuiz() {
  main.innerHTML = intro('決まり字で、瞬間暗記。','上の句から下の句を選ぼう。')
    + statHtml() + `<div class="workspace"><section class="panel">${quiz ? questionHTML() : quizSetup()}</section>${side()}</div>`;
  byId('startEasy').onclick = () => {
    if (quiz) {
      const completed = quizLog.status === 'complete';
      if (!completed && !confirm('練習を途中で終了しますか？ 確定した回答は保存されます。')) return;
      finishQuiz(!completed, false);
    }
    page = 'quiz';
    scope = '1';
    focusIds = null;
    startQuiz();
  };
  if (!quiz) {
    byId('scope').onchange = e => { scope = e.target.value; focusIds = null; renderQuiz(); byId('scope').focus(); };
    for (const id of ['count', 'prompt', 'order', 'repeat']) {
      byId(id).onchange = e => {
        settings[id] = id === 'repeat' ? e.target.checked : id === 'count' ? Number(e.target.value) : e.target.value;
        renderQuiz();
        byId(id).focus();
      };
    }
    byId('start').onclick = startQuiz;
    return;
  }
  main.querySelectorAll('.option').forEach(button => button.onclick = () => answer(Number(button.dataset.id)));
  byId('skip').onclick = () => answer(null);
  byId('next').onclick = nextQuestion;
  byId('stop').onclick = () => {
    if (confirm('練習を途中で終了しますか？ 確定した回答は保存されます。')) finishQuiz(true);
  };
  if (quiz.shownAt === null) quiz.shownAt = performance.now();
}
function quizSetup() {
  const count = focusIds ? focusIds.length : pool(scope).length;
  const actual = settings.repeat && count ? settings.count : Math.min(settings.count, count);
  const empty = scope === 'weak' ? '復習対象の札がありません。' : scope === 'new' ? '未学習の札がありません。' : '出題できる札がありません。';
  return `<div class="settings">
    ${scopeHTML()}
    ${choose('count', '問題数', [10,20,50,100].map(n => [n, n + '問']), settings.count)}
    ${choose('prompt', '問題表示', [['key','決まり字だけ'],['full','上の句全文']], settings.prompt)}
    ${choose('order', '出題順', [['priority','学習優先'],['random','ランダム']], settings.order)}
    <label class="repeat"><input id="repeat" type="checkbox" ${settings.repeat ? 'checked' : ''}> 繰り返し出題</label>
    </div><p class="sub" role="status">${actual ? `${focusIds ? '今回の復習札から ' : ''}${actual}問出題します。` : empty}</p>
    <div class="controls"><button class="primary" id="start" ${actual ? '' : 'disabled'}>練習を始める</button></div>`;
}
function questionHTML() {
  const { poem, options, answer, answers, total, settings } = quiz;
  const heading = `${answers.length + Number(!answer)} / ${total}問`;
  const feedback = answer ? `<b class="${answer.outcome === 'right' ? '' : 'incorrect'}">${{
    right: '正解！', wrong: '不正解', skip: 'スキップ'
  }[answer.outcome]}</b>　${poem.upper}<br>${poem.lower}${detailButton(poem)}` : '選択肢をクリック、または 1〜4 キーで回答';
  return `<div class="panel-title"><span>${heading}</span><span class="tag">${poem.keyLength}字決まり</span></div>
    ${promptHTML(poem, settings.prompt, answer ? `${poem.author} · 第${poem.id}首` : '対応する下の句は？')}
    <div class="option-label">下の句を選択</div><div class="options">${options.map((p,i) => {
      const state = answer ? p.id === poem.id ? 'correct' : p.id === answer.choiceId ? 'wrong' : '' : '';
      return `<button class="option ${state}" data-id="${p.id}" ${answer ? 'disabled' : ''}><kbd>${i+1}</kbd>
        <span>${p.lower.replace(' ', '\n')}${state === 'correct' ? '<small>正解札</small>' : ''}</span></button>`;
    }).join('')}</div>
    <div class="feedback" role="status">${feedback}</div>
    <div class="controls"><button class="plain" id="stop" ${answers.length >= total ? 'disabled' : ''}>途中で終了</button><button class="plain" id="skip" ${answer ? 'disabled' : ''}>スキップ</button>
      <button class="primary" id="next" ${answer ? '' : 'disabled'}>${answers.length >= total ? '結果を見る' : '次の問題'}</button></div>`;
}
function answer(id) {
  if (!quiz || quiz.answer) return;
  const poem = quiz.poem;
  const item = quiz.record(id, performance.now() - quiz.shownAt);
  if (!item) return;
  const known = mastered(poem);
  const complete = quiz.answers.length === quiz.total;
  study.record(quizLog, item, complete ? Date.now() : null);
  updateStorageNotice();
  item.mastered = !known && mastered(poem);
  renderQuiz();
  byId('next').focus({preventScroll:true});
}
function nextQuestion() {
  if (!quiz?.answer) return;
  if (!quiz.next()) { finishQuiz(false); return; }
  renderQuiz();
  byId('question').focus({preventScroll:true});
}
function finishQuiz(interrupted, show = true) {
  study.close(quizLog, interrupted ? 'interrupted' : 'complete');
  result = {answers:quiz.answers, settings:quiz.settings, interrupted, elapsed:quizLog.elapsedMs};
  quiz = null;
  quizLog = null;
  updateStorageNotice();
  page = 'result';
  if (show) {
    render();
    main.querySelector('h1').focus();
  }
}
function renderResult() {
  const summary = summarize(result.answers);
  main.innerHTML = intro('クイズ結果',result.interrupted ? '途中終了' : 'セット完了') + `<section class="panel">
    <dl class="result-stats">
      <div><dt>回答済み</dt><dd>${result.answers.length}問</dd></div>
      <div><dt>正解 / 誤答 / スキップ</dt><dd>${summary.right} / ${summary.wrong} / ${summary.skip}</dd></div>
      <div><dt>正答率</dt><dd>${summary.accuracy === null ? '—' : summary.accuracy + '%'}</dd></div>
      <div><dt>正解時の平均</dt><dd>${seconds(summary.average)}</dd></div>
      <div><dt>正解時の中央値</dt><dd>${seconds(summary.median)}</dd></div>
      ${quickRecallHTML(result.answers)}
      <div><dt>合計練習時間</dt><dd>${seconds(result.elapsed)}</dd></div>
      <div><dt>新たに習得</dt><dd>${summary.mastered}首</dd></div>
    </dl>
    ${summary.missed.length ? `<h2>誤答・スキップした札</h2>${summary.missed.map(id => {
      const p = poems[id - 1];
      return `<div class="review-row"><div><span class="key">${p.key}</span><p>${p.lower}</p><p class="sub">${p.meaning}</p></div>${detailButton(p)}</div>`;
    }).join('')}` : ''}
    <div class="controls result-actions">
      <button class="primary" id="retry" ${summary.missed.length ? '' : 'disabled'}>間違えた札だけ復習</button>
      <button class="secondary" id="again">同じ設定で新セット</button>
      <button class="plain" id="home">トップに戻る</button>
    </div></section>`;
  main.querySelector('h1').tabIndex = -1;
  byId('retry').onclick = () => {
    focusIds = summary.missed;
    settings = {...result.settings, repeat:false};
    startQuiz();
  };
  byId('again').onclick = () => {
    settings = {...result.settings};
    scope = settings.scope;
    focusIds = settings.focusIds;
    page = 'quiz';
    const candidates = focusIds || pool(scope);
    if (candidates.length) startQuiz();
    else render();
  };
  byId('home').onclick = () => { page = 'quiz'; focusIds = null; render(); byId('scope').focus(); };
}
function startKaruta() {
  karuta = new Karuta(poems, karutaSettings);
  if (!karutaSettings.preview) beginKaruta();
  page = 'karuta';
  render();
  main.querySelector('h1').focus();
}
function beginKaruta() {
  karuta.start();
  karutaLog = study.begin('karuta', karuta.settings, karuta.startedAt);
}
function renderKaruta() {
  main.innerHTML = intro('実戦かるた', '場に並んだ取り札から、上の句に合う一枚を取ろう。');
  main.querySelector('h1').tabIndex = -1;
  if (!karuta) {
    main.insertAdjacentHTML('beforeend', `<section class="panel"><div class="settings">
      ${choose('cards', '取り札の枚数', [10,25,50].map(n => [n,n + '枚']), karutaSettings.count)}
      ${choose('karuta-prompt', '問題表示', [['key','決まり字だけ'],['full','上の句全文']], karutaSettings.prompt)}
      <label class="repeat"><input type="checkbox" id="preview" ${karutaSettings.preview ? 'checked' : ''}> 開始前に札を見る</label>
      </div><button class="primary" id="karuta-start">練習を始める</button></section>`);
    byId('cards').onchange = e => { karutaSettings.count = Number(e.target.value); };
    byId('karuta-prompt').onchange = e => { karutaSettings.prompt = e.target.value; };
    byId('preview').onchange = e => { karutaSettings.preview = e.target.checked; };
    byId('karuta-start').onclick = startKaruta;
    return;
  }
  main.insertAdjacentHTML('beforeend', `<section class="panel karuta-panel">
    <div class="karuta-prompt"><div class="panel-title"><span id="karuta-progress"></span>
      <button id="karuta-stop" class="plain">途中で終了</button></div>
      <p class="karuta-verse" id="karuta-verse"></p>
      <p class="karuta-message" id="karuta-message" role="status"></p></div>
    <div class="karuta-board">${karuta.board.map(p => `<button class="karuta-card" data-card="${p.id}"
      ${karuta.startedAt === null || karuta.taken.has(p.id) ? 'disabled' : ''}>
      <span>${p.lower.split(' ').map(line => `<span>${line}</span>`).join('')}</span></button>`).join('')}</div>
    </section>`);
  const board = main.querySelector('.karuta-board');
  board.onclick = event => {
    const button = event.target.closest('[data-card]');
    if (button) selectKaruta(button);
  };
  byId('karuta-stop').onclick = () => {
    if (confirm('練習を途中で終了しますか？ 確定した回答は保存されます。')) finishKaruta(true);
  };
  if (karuta.startedAt === null) {
    byId('karuta-verse').textContent = '暗記時間';
    byId('karuta-progress').textContent = `${karuta.board.length}枚`;
    byId('karuta-message').innerHTML = '<button class="secondary" id="karuta-ready">出題を始める</button>';
    byId('karuta-ready').onclick = () => {
      beginKaruta();
      board.querySelectorAll('button').forEach(button => { button.disabled = false; });
      showKarutaPrompt();
      board.querySelector('button').focus({preventScroll:true});
    };
  } else showKarutaPrompt();
}
function showKarutaPrompt(message = '') {
  const remaining = karuta.board.length - karuta.taken.size;
  byId('karuta-progress').textContent = `残り ${remaining} / ${karuta.board.length}枚`;
  byId('karuta-verse').textContent = karuta.settings.prompt === 'key' ? karuta.poem.key : karuta.poem.upper;
  byId('karuta-message').textContent = message || '下の句の札を取ってください。';
  karuta.shownAt = performance.now();
}
function selectKaruta(button) {
  if (!karuta) return;
  const answer = karuta.select(Number(button.dataset.card), performance.now() - karuta.shownAt);
  if (!answer) return;
  const {outcome, poemId, choiceId, elapsedMs} = answer;
  study.record(karutaLog, {outcome, poemId, choiceId, elapsedMs}, !karuta.poem ? Date.now() : null);
  updateStorageNotice();
  if (answer.outcome === 'touch') {
    byId('karuta-message').textContent = `お手つき ${karuta.touches.length}回 · 正しい札を探してください。`;
    return;
  }
  const hadFocus = button === document.activeElement;
  button.disabled = true;
  button.classList.add('taken');
  button.setAttribute('aria-label', '取得済み');
  if (!karuta.poem) {
    finishKaruta(false);
    return;
  }
  showKarutaPrompt('正解！ 次の札を探してください。');
  const nextButton = [...main.querySelectorAll('.karuta-card')].find(item => !item.disabled);
  if (hadFocus) nextButton.focus({preventScroll:true});
}
function finishKaruta(interrupted, show = true) {
  study.close(karutaLog, interrupted ? 'interrupted' : 'complete');
  karutaResult = {
    answers:karuta.answers,
    pending:karuta.touches.length ? {poemId:karuta.poem.id, touches:karuta.touches} : null,
    count:karuta.board.length,
    elapsed:karutaLog?.elapsedMs ?? 0,
    interrupted
  };
  karuta = null;
  karutaLog = null;
  updateStorageNotice();
  page = 'karutaResult';
  if (show) {
    render();
    main.querySelector('h1').focus();
  }
}
function renderKarutaResult() {
  const {answers, pending, elapsed, count, interrupted} = karutaResult;
  const summary = summarize(answers);
  const missed = [...answers, ...(pending ? [pending] : [])].filter(item => item.touches.length);
  const touches = missed.reduce((sum, item) => sum + item.touches.length, 0);
  main.innerHTML = intro('実戦かるたの結果', interrupted ? '途中終了' : 'すべての札を取得') +
    `<section class="panel"><dl class="result-stats">
      <div><dt>正しく取った札</dt><dd>${answers.length} / ${count}枚</dd></div>
      <div><dt>お手つき</dt><dd>${touches}回</dd></div>
      <div><dt>正解時の平均</dt><dd>${seconds(summary.average)}</dd></div>
      <div><dt>正解時の中央値</dt><dd>${seconds(summary.median)}</dd></div>
      ${quickRecallHTML(answers)}
      <div><dt>合計練習時間</dt><dd>${seconds(elapsed)}</dd></div>
      </dl>
    ${missed.length ? `<h2>お手つきがあった問題</h2>${missed.map(item => {
      const p = poems[item.poemId - 1];
      return `<div class="review-row"><div><span class="key">${p.key}</span><p>${p.lower}</p>
        <p class="sub">触れた札 · ${item.touches.map(id => poems[id - 1].lower).join(' ／ ')}</p>
        </div>${detailButton(p)}</div>`;
    }).join('')}` : ''}
    <div class="controls result-actions"><button class="primary" id="karuta-again">同じ設定で再挑戦</button>
      <button class="plain" id="karuta-back">枚数設定に戻る</button></div></section>`;
  main.querySelector('h1').tabIndex = -1;
  byId('karuta-again').onclick = startKaruta;
  byId('karuta-back').onclick = () => { page = 'karuta'; render(); byId('cards').focus(); };
}
function renderFlash() {
  main.innerHTML = intro('暗記カード','決まり字を見て、下の句を思い出してから答えを確認。')
    + statHtml() + `<div class="workspace"><section class="panel flash"><div class="settings">${scopeHTML(flashScope)}</div>
    ${flashP ? `${promptHTML(flashP, 'key', flashP.keyLength + '字決まり')}
    <div class="answer">${flipped ? `${flashP.lower}<p class="sub">${flashP.upper} · ${flashP.author}</p>${detailButton(flashP)}`
      : '下の句を思い出してみよう。'}</div>
    <div class="flash-buttons">${flipped ? '<button class="secondary" id="hard">まだ覚えてない</button><button class="primary" id="easy">覚えていた</button>'
      : '<button class="primary" id="flip">答えを見る</button>'}</div>` : '<div class="empty">出題できる札がありません。</div>'}</section>${side()}</div>`;
  function setScope(value) {
    study.close(flashLog, 'complete');
    flashLog = null;
    flashScope = value;
    flashP = pickFlash();
    flipped = false;
    updateStorageNotice();
    renderFlash();
    byId('scope').focus();
  }
  byId('scope').onchange = e => setScope(e.target.value);
  byId('startEasy').onclick = () => setScope('1');
  if (!flashP) return;
  if (!flipped) {
    byId('flip').onclick = () => {
      flipped = true;
      renderFlash();
      byId('hard').focus({preventScroll:true});
    };
    return;
  }
  for (const [button, outcome] of [['hard','forgotten'],['easy','remembered']]) {
    byId(button).onclick = () => {
      flashLog ??= study.begin('flash', {scope:flashScope});
      study.record(flashLog, {poemId:flashP.id, outcome});
      flashCount++;
      flashP = pickFlash(flashP);
      flipped = false;
      updateStorageNotice();
      renderFlash();
      byId('flip')?.focus({preventScroll:true});
    };
  }
}
function card(p){return '<article class="poem" tabindex="0" role="button" data-id="'+p.id+'"><div class="poem-top"><span>第'+p.id+'首 · '+p.author+'</span><span>'+(mastered(p)?'習得済':p.key.length+'字')+'</span></div><div class="key">'+p.key+'</div><p>'+p.upper+'</p><p class="lower">'+p.lower+'</p></article>'}
function listResults(){let a=poems.filter(p=>(filter==='all'||(filter==='mastered'?mastered(p):p.key.length===Number(filter)))&&[p.upper,p.lower,p.key,p.keyReading??p.key,p.author,String(p.id)].some(x=>normalize(x).includes(normalize(search))));document.getElementById('results').innerHTML=a.length?a.map(card).join(''):'<p class="empty">該当する札がありません。</p>';document.getElementById('count').textContent=a.length+'首';document.querySelectorAll('.poem').forEach(b=>{const open=()=>openDetail(poems[Number(b.dataset.id)-1], true);b.onclick=open;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}})}
function renderList(){main.innerHTML=intro('100首一覧','決まり字・上の句・下の句・歌人名で探せます。')+'<div class="filters"><input id="search" placeholder="歌・決まり字・作者を検索" aria-label="検索"><select id="filter" aria-label="絞り込み">'+[['all','全100首'],['1','1字決まり'],['2','2字決まり'],['3','3字決まり'],['4','4字決まり'],['5','5字決まり'],['6','6字決まり'],['mastered','習得済み']].map(([v,t])=>'<option value="'+v+'" '+(filter===v?'selected':'')+'>'+t+'</option>').join('')+'</select></div><p id="count" class="sub" style="margin-bottom:10px"></p><div class="list" id="results"></div>';let input=document.getElementById('search');input.value=search;input.oninput=e=>{search=e.target.value;listResults()};document.getElementById('filter').onchange=e=>{filter=e.target.value;listResults()};listResults()}
function renderReview() {
  const difficulty = p => stats(p).wrong + stats(p).skip + stats(p).touches;
  const weak = poems.filter(isWeak).sort((a,b) => difficulty(b) - difficulty(a));
  main.innerHTML = intro('苦手札復習','誤答・スキップ・お手つきがあった札を覚え直す。') + statHtml() +
    `<section class="panel"><div class="intro"><h2>復習対象 ${weak.length}首</h2>
      <button id="practice" class="primary" ${weak.length ? '' : 'disabled'}>苦手札だけ練習</button></div>
      ${weak.length ? weak.map(p => {
        const record = stats(p);
        return `<div class="review-row"><div><div class="key">${p.key}</div><p>${p.lower}</p>
          <p class="sub">誤答 ${record.wrong}回 · スキップ ${record.skip}回 · お手つき ${record.touches}回 · 連続正解 ${record.streak}/${LEARNING.masteryStreak}</p>
          </div>${detailButton(p)}</div>`;
      }).join('') : '<p class="empty">まだ苦手札はありません。クイズで腕試ししましょう。</p>'}</section>`;
  byId('practice').onclick = () => { page = 'quiz'; scope = 'weak'; focusIds = null; startQuiz(); };
}
const dateFormat = new Intl.DateTimeFormat('ja-JP', {dateStyle:'medium', timeStyle:'short'});
function renderHistory() {
  const modes = [['quiz','爆速クイズ'],['karuta','実戦かるた'],['flash','暗記カード']];
  const history = study.history;
  main.innerHTML = intro('学習記録','このブラウザでの練習の履歴。') + statHtml() +
    modes.map(([mode,label]) => {
      const sessions = history.filter(session => session.mode === mode);
      return `<section class="panel history"><h2>${label}</h2>
      ${sessions.length ? sessions.map(session => {
        const {events, status} = session;
        const count = outcome => events.filter(event => event.outcome === outcome).length;
        const result = summarize(events);
        const figures = mode === 'quiz' ? `正解 ${result.right} · 誤答 ${result.wrong} · スキップ ${result.skip} · 正答率 ${result.accuracy === null ? '—' : result.accuracy + '%'}`
          : mode === 'karuta' ? `取得 ${count('right')}枚 · お手つき ${count('touch')}回`
          : `覚えていた ${count('remembered')}枚 · まだ覚えていない ${count('forgotten')}枚`;
        const validDate = new Date(session.startedAt);
        const date = Number.isFinite(validDate.getTime()) ? dateFormat.format(validDate) : '日時不明';
        return `<div class="review-row"><div><p>${date} · ${{complete:'完了',interrupted:'途中終了',active:'未完了'}[status]}</p>
          <p class="sub">${figures}${mode === 'flash' ? '' : ` · 正解時の中央値 ${seconds(result.median)}`}</p></div>
          ${mode === 'flash' ? '' : `<span class="tag">${seconds(session.elapsedMs)}</span>`}</div>`;
      }).join('') : '<p class="sub">練習履歴はありません。</p>'}</section>`;
    }).join('');
}
function render() {
  if (!poems.length) return;
  updateStorageNotice();
  renderNav();
  ({quiz:renderQuiz, result:renderResult, karuta:renderKaruta, karutaResult:renderKarutaResult, flash:renderFlash, list:renderList, review:renderReview, history:renderHistory}[page])();
}
document.addEventListener('keydown', event => {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ' || /^[1-4]$/.test(event.key))) {
    if ((page === 'quiz' && quiz) || (page === 'karuta' && karuta) || page === 'flash') event.preventDefault();
    return;
  }
  if (detail.open || page !== 'quiz' || !quiz || event.defaultPrevented || event.isComposing ||
      event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input,select,textarea,[contenteditable]')) return;
  if (/^[1-4]$/.test(event.key) && !quiz.answer) answer(quiz.options[Number(event.key) - 1].id);
  else if ((event.key === 'Enter' || event.key === ' ') && quiz.answer && !event.target.closest?.('button,a')) {
    event.preventDefault();
    nextQuestion();
  }
});
render();
