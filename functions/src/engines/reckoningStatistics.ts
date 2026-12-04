export interface ReckoningBattleStatistics {
  matchId: string;
  coverage: 'COMPLETE' | 'PARTIAL' | 'PENDING';
  participants: readonly {playerId: string; survival: 'STANDING' | 'FALLEN' | 'UNKNOWN'}[];
  eliminations: readonly {fallenPlayerId: string; eliminatorPlayerId: string; evidenceId: string; authorityRevision: string}[];
  method: 'RECKONING_VICTIM_TESTIMONY_V1';
}

export function aggregateReckoningStatistics(battles: readonly ReckoningBattleStatistics[]) {
  const players = new Set(battles.flatMap(battle => battle.participants.map(player => player.playerId)));
  return [...players].sort().map(playerId => {
    const played = battles.filter(battle => battle.participants.some(player => player.playerId === playerId));
    const reviewed = played.filter(battle => battle.coverage === 'COMPLETE');
    const counts = reviewed.map(battle => battle.eliminations.filter(row => row.eliminatorPlayerId === playerId).length);
    const observed = played.flatMap(battle => battle.eliminations.filter(row => row.eliminatorPlayerId === playerId)
      .map(row => ({matchId:battle.matchId, opponentId:row.fallenPlayerId})));
    const survival = played.map(battle => battle.participants.find(player => player.playerId === playerId)?.survival)
      .filter(value => value === 'STANDING' || value === 'FALLEN');
    const eliminated = survival.filter(value => value === 'FALLEN').length;
    return {
      playerId, eligibleBattles:played.length, reviewedBattles:reviewed.length, knownSurvival:survival.length,
      eliminations:observed.length || (reviewed.length === played.length ? 0 : null),
      eliminationsPerReviewedBattle:counts.length ? counts.reduce((total,count) => total + count, 0) / counts.length : null,
      mostEliminations:counts.length ? Math.max(...counts) : null,
      timesEliminated:survival.length ? eliminated : null,
      survivalRate:survival.length ? (survival.length - eliminated) / survival.length : null,
      headToHead:observed,
    };
  });
}
