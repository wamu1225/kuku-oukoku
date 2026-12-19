import { useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../App';
import { LearningEngine } from '../utils/LearningEngine';
import { IdleManager } from '../utils/IdleManager';
import { KUKU_READINGS } from '../data/kukuReadings';
import { DotGrid } from '../components/DotGrid';
import { Confetti } from '../components/Confetti';
import { vibrateCorrect, vibrateWrong } from '../utils/haptics';
import { speak, speechSupported } from '../utils/speech';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];

export function Learning({ level, onComplete }: { level: number; onComplete: () => void }) {
  // 設定は mount 時に 1 度だけ読む（render 毎の localStorage アクセス防止）
  const showHint = useMemo(() => LearningEngine.loadState().settings?.showAnswerHint === true, []);
  const canSpeak = useMemo(() => speechSupported(), []);
  const [phase, setPhase] = useState<'list' | 'quiz' | 'done'>('list');
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [resultMsg, setResultMsg] = useState('');
  const successTimerRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const endedRef = useRef(false);
  const [flashWrong, setFlashWrong] = useState(false);
  const [wrongCount, setWrongCount] = useState(0);
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  // ③自己発見の改善（O-3-21）：デフォルト設定（showAnswerHint=false）だと、
  // 忘れた九九を間違え続けても正解が分からないまま無限にやり直しになる詰まりどころだった。
  // 実は読み上げ（🗣️）の九九の唱え方に答えが含まれているが、困っている子どもが
  // それに気づく手がかりが無かったため、2回間違えたら読み上げボタンを案内する。
  useEffect(() => { setWrongCount(0); }, [index]);

  const problems = Array.from({ length: 9 }, (_, i) => ({ a: level, b: i + 1 }));
  // おわりの画面で アタックへ さそうのは、アタックで その だんが ひらいているときだけ（O-3-54：まなぶは ぜんぶ ひらくが アタックの順路は そのまま）
  const canAttack = useMemo(() => {
    if (phase !== 'done') return false;
    const st = LearningEngine.loadState();
    return !!st.unlockedModes?.includes('attack' as never) && (st.unlockedLevels ?? []).includes(level);
  }, [phase, level]);
  const current = problems[index];

  useEffect(() => {
    setIndex(0);
    setInput('');
    setPhase('list');
    endedRef.current = false;
  }, [level]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    // phase が quiz → list/done に変わったら、保留中の success timeout をキャンセル
    if (phase !== 'quiz' && successTimerRef.current) {
      window.clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, [phase]);

  const startQuiz = () => {
    setIndex(0);
    setInput('');
    setShowSuccess(false);
    setPhase('quiz');
    endedRef.current = false;
  };

  const handleKey = (key: string) => {
    if (phase !== 'quiz' || showSuccess || flashWrong) return;
    if (key === 'C') return setInput('');
    if (key === '⌫') return setInput(input.slice(0, -1));
    const next = input + key;
    const answer = current.a * current.b;
    const maxLen = answer.toString().length;
    if (next.length > maxLen) return;
    if (parseInt(next) === answer) {
      vibrateCorrect();
      setShowSuccess(true);
      setInput(next);
      LearningEngine.clearMistake(current.a, current.b);
      successTimerRef.current = window.setTimeout(() => {
        successTimerRef.current = null;
        if (phaseRef.current !== 'quiz' || endedRef.current) return;
        setShowSuccess(false);
        setInput('');
        if (index >= problems.length - 1) {
          finish();
        } else {
          setIndex(index + 1);
        }
      }, 400);
    } else if (next.length === maxLen) {
      // 桁数に達したのに正解と一致しない → 不正解
      vibrateWrong();
      setInput(next);
      setFlashWrong(true);
      setWrongCount((c) => c + 1);
      LearningEngine.recordMistake(current.a, current.b);
      wrongTimerRef.current = window.setTimeout(() => {
        wrongTimerRef.current = null;
        if (phaseRef.current !== 'quiz') return;
        setFlashWrong(false);
        setInput('');
      }, 1600);
    } else {
      setInput(next);
    }
  };

  const finish = () => {
    if (endedRef.current) return;
    endedRef.current = true;
    const { kpGained } = LearningEngine.setLearningCompleted(level);
    setPhase('done');
    setResultMsg(`よくがんばったね！\n${IdleManager.formatBigNumber(kpGained)} KP ＆ はなまるスタンプ +1 ゲット！`);
    onComplete();
  };

  if (phase === 'done') {
    return (
      <div className="screen result-screen">
        <Confetti count={40} />
        <div className="result-symbol" aria-hidden="true">🌼</div>
        <h1 className="result-title">クリア！</h1>
        <p className="result-msg">{resultMsg.split('\n').map((line, i) => (
          <span key={i}>{i > 0 && <br />}{line}</span>
        ))}</p>
        {canAttack ? (
          <p className="result-hint">⚡ アタックモードで ちからだめしも できるよ</p>
        ) : (
          <p className="result-hint">🌫 くもくもで {level}のだんの あなあき九九にも ちょうせんできるよ</p>
        )}
        <div className="result-actions">
          {canAttack ? (
            <button className="btn-primary" onClick={() => navigate(`/attack/${level}/`)}>⚡ {level}のだんで アタック</button>
          ) : (
            <button className="btn-primary" onClick={() => navigate('/blank/')}>🌫 くもくもで れんしゅう</button>
          )}
          <button className="btn-secondary" onClick={() => navigate('/learn/')}>べつの だん</button>
          <button className="btn-secondary" onClick={() => navigate('/')}>ホームへ</button>
        </div>
      </div>
    );
  }

  if (phase === 'list') {
    return (
      <div className="screen">
        <h1 className="screen-title">{level}のだんを まなぼう！</h1>
        <p className="screen-desc">
          まずは九九を <strong>声に出して</strong> よんで おぼえよう。{level < 10 && <>みぎがわの ドットは、{level}こずつの まとまりが よこに ならんでいるよ。</>}
          おぼえたら 下のボタンで <strong>クイズ</strong>に すすもう。
        </p>
        {level < 10 && (
          <p className="screen-desc learning-swap-tip">
            💡 {level}×2 と 2×{level} は こたえが おなじだよ。かけ算は 前と後ろを 入れかえても こたえは かわらないんだ。かたっぽ おぼえれば、もう かたっぽも わかるね！
          </p>
        )}
        {level < 10 && (
          <div className="learning-step-up" aria-label={`かける数が 1 ふえると、こたえは ${level} ずつ ふえる`}>
            <p className="learning-step-up-title">📈 かける数が 1 ふえると、こたえは <strong>{level} ずつ</strong> ふえるよ</p>
            <div className="learning-step-up-row" aria-hidden="true">
              {problems.map((p, i) => (
                <span key={p.b} className="learning-step-up-item">
                  {i > 0 && <span className="learning-step-up-plus">+{level}</span>}
                  <span className="learning-step-up-num">{p.a * p.b}</span>
                </span>
              ))}
            </div>
            <p className="learning-step-up-note">わすれたら、ひとつ前の こたえに {level} を たせば いいね。（れい：{level}×3 は {level * 2} + {level} = {level * 3}）</p>
          </div>
        )}
        <div className="kuku-list">
          {problems.map((p) => (
            <div key={p.b} className="kuku-card kuku-card-v2">
              <div className="kuku-formula-block">
                <div className="kuku-formula">
                  {p.a} × {p.b} = <span className="kuku-answer">{p.a * p.b}</span>
                </div>
                {level < 10 && (
                  <div className="kuku-reading">
                    🗣️ {KUKU_READINGS[`${p.a}x${p.b}`] || ''}
                    {canSpeak && (
                      <button
                        type="button"
                        className="kuku-speak-btn"
                        aria-label="よみあげる"
                        onClick={() => speak(KUKU_READINGS[`${p.a}x${p.b}`] || '')}
                      >🔊</button>
                    )}
                  </div>
                )}
              </div>
              {level < 10 && (
                <div className="kuku-dotgrid">
                  <DotGrid a={p.a} b={p.b} size={9} />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="action-row action-row-stacked">
          <button className="btn-primary big" onClick={startQuiz}>もんだいをといてみる →</button>
          <button className="btn-link" onClick={() => navigate('/learn/')}>← べつの だんを えらぶ</button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen quiz-screen">
      <div className="quiz-header quiz-header-learning">
        <button
          className="quiz-back-icon"
          onClick={() => setPhase('list')}
          aria-label="かくにんに もどる"
          title="かくにんに もどる"
        >←</button>
        <span className="quiz-counter">{index + 1} / {problems.length}</span>
        {level < 10 && (
          <span className="quiz-reading">
            🗣️ {KUKU_READINGS[`${current.a}x${current.b}`] || ''}
            {canSpeak && (
              <button
                type="button"
                className="kuku-speak-btn kuku-speak-btn-inline"
                aria-label="よみあげる"
                onClick={() => speak(KUKU_READINGS[`${current.a}x${current.b}`] || '')}
              >🔊</button>
            )}
          </span>
        )}
      </div>
      <div className={`quiz-problem ${flashWrong ? 'flash-wrong' : ''}`}>
        <span className="quiz-equation">{current.a} × {current.b} =</span>
        <span className={`quiz-input ${showSuccess ? 'success' : ''} ${flashWrong ? 'wrong' : ''}`}>
          {showSuccess ? '✓' : input || (showHint ? <span className="answer-hint">{current.a * current.b}</span> : <span className="placeholder-q">?</span>)}
        </span>
      </div>
      {flashWrong && (
        <p className="quiz-wrong-msg">ざんねん… こたえは <strong>{current.a * current.b}</strong> だよ</p>
      )}
      {!showHint && wrongCount >= 2 && canSpeak && level < 10 && (
        <p className="quiz-hint-nudge">🔊を おしてみてね。となえかたに こたえが かくれているよ</p>
      )}
      {level < 10 && (
        <div className="quiz-dotgrid-mini" aria-hidden="true">
          <DotGrid a={current.a} b={current.b} size={8} color="#94a3b8" />
        </div>
      )}
      <div className="keypad">
        {KEYS.map((key) => (
          <button key={key} className="keypad-btn" onClick={() => handleKey(key)} aria-label={key}>
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}
