import type { KukuState } from '../types';
import { navigate } from '../App';
import { getDanRankName } from '../data/danLevels';
import { IdleManager } from '../utils/IdleManager';
import { LearningEngine } from '../utils/LearningEngine';

const MASTERY_LABEL: Record<string, string> = { gold: '金', silver: '銀', bronze: '銅' };

// 🔒 は「まだ あんないしていない」の しるし（O-3-54・12-19）。だんいにんていで すすむと ここに あんないが ふえる
function getLockMessage(level: number): string {
  if (level === 10) {
    return '🔒 くらやみの しれんを のりこえたら あんないするよ';
  }
  const threshold = level <= 6 ? 3 : level <= 9 ? 6 : level <= 13 ? 11 : level <= 16 ? 14 : level <= 19 ? 17 : 20;
  return `🔒 だんいにんてい ${getDanRankName(threshold)}に なったら あんないするよ`;
}

// 「まなぶ」は 学ぶことに かぎを かけない：1〜9の だんは さいしょから ぜんぶ ひらく（O-3-54・12-19）。
// アタックの ひらきかたは これまでどおり unlockedLevels（だんいにんていの すすみ）に したがう
const LEARN_ALWAYS_OPEN = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const BADGE_LABEL: Record<string, string> = {
  diamond: 'ダイヤ',
  gold: '金',
  silver: '銀',
  bronze: '銅',
  clear: 'クリア',
};

const BADGE_EMOJI: Record<string, string> = {
  diamond: '💎',
  gold: '🥇',
  silver: '🥈',
  bronze: '🥉',
  clear: '✅',
};

export function LevelSelect({ mode, state }: { mode: 'learn' | 'attack'; state: KukuState }) {
  const isLearn = mode === 'learn';
  const title = isLearn ? 'まなぶ' : 'タイムアタック';
  const description = isLearn
    ? 'どの だんからでも れんしゅうできるよ。がっこうで ならっている だんを えらんで、ゆっくり九九を確認してから もんだいに ちょうせんしよう'
    : 'タイムを競って、きんメダルをめざそう';

  const baseUnlocked = state.unlockedLevels ?? [1];
  const unlocked = isLearn ? Array.from(new Set([...LEARN_ALWAYS_OPEN, ...baseUnlocked])) : baseUnlocked;
  const showLegendary = unlocked.some((l) => l >= 10);
  const maxLevel = showLegendary ? 20 : 9;
  const allLevels = Array.from({ length: maxLevel }, (_, i) => i + 1);
  const topMistakes = isLearn ? LearningEngine.getTopMistakes(state, 5) : [];

  return (
    <div className="screen">
      <h1 className="screen-title">{title}</h1>
      <p className="screen-desc">{description}</p>

      {topMistakes.length > 0 && (
        <div className="mistake-review">
          <h2 className="mistake-review-title">🔁 よく まちがえる もんだい</h2>
          <div className="mistake-review-list">
            {topMistakes.map((m) => (
              <button
                key={`${m.a}x${m.b}`}
                className="mistake-review-item"
                onClick={() => navigate(`/learn/${m.a}/`)}
              >
                {m.a} × {m.b}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="level-grid">
        {allLevels.map((level) => {
          const isUnlocked = unlocked.includes(level);
          const best = state.tableBests[level];
          const showLearnCompleted = isLearn && best?.isCompleted;
          const showAttackBadge = !isLearn && best?.badge;
          const masteryInfo = isLearn && isUnlocked ? IdleManager.getMasteryInfo(state, level) : null;

          return (
            <button
              key={level}
              className={`level-card ${isUnlocked ? '' : 'locked'}`}
              disabled={!isUnlocked}
              onClick={() => navigate(`/${mode}/${level}/`)}
              aria-label={`${level}のだん${isUnlocked ? '' : '（ロック中）'}`}
            >
              <span className="level-number">{level}のだん</span>
              {showLearnCompleted && (
                <span className="level-status" title="クリア済み">💮</span>
              )}
              {showAttackBadge && best.badge && (
                <span className="level-status">
                  {BADGE_EMOJI[best.badge]} {BADGE_LABEL[best.badge]}
                </span>
              )}
              {best?.bestTimeMs && !isLearn ? (
                <span className="level-time">{(best.bestTimeMs / 1000).toFixed(2)}びょう</span>
              ) : null}
              {masteryInfo && masteryInfo.badge !== 'none' && (
                <span className={`mastery-badge mastery-${masteryInfo.badge} level-mastery-badge`}>
                  なれているど {MASTERY_LABEL[masteryInfo.badge]}
                </span>
              )}
              {!isUnlocked && (
                <span className="level-locked-msg">{getLockMessage(level)}</span>
              )}
            </button>
          );
        })}
      </div>

      <button className="back-link" onClick={() => navigate('/')}>← ホームへ</button>
    </div>
  );
}
