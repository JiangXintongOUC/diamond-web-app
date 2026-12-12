const DiamondMatchSave = (() => {
  const key = 'diamond.match';
  const version = 1;
  const between = (value, min, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(value) && value >= min && value <= max;
  const isTeam = value => value === 'home' || value === 'away';
  const isHalf = value => value && between(value.inning, 1) && ['top', 'bottom'].includes(value.half);

  function isPitchFollowup(play) {
    if (play === undefined) return true;
    if (!play || !between(play.base, 1, 3) || typeof play.late !== 'boolean') return false;
    if (play.kind === 'bunt') return [1, 3].includes(play.base) && ['P', '3B'].includes(play.fielder) &&
      typeof play.squeeze === 'boolean';
    return ['wildPitch', 'passedBall', 'catcherPickoff'].includes(play.kind);
  }

  function isState(state, roles) {
    return Boolean(isHalf(state) && isTeam(state.team) && roles.includes(state.role) &&
      between(state.round, 1) && between(state.sequence, 0) && between(state.outs, 0, 3) &&
      between(state.bases, 0, 7) && between(state.home, 0) && between(state.away, 0) &&
      between(state.eventSeed, 0, 0xffffffff) && typeof state.complete === 'boolean' &&
      between(state.battingOrder?.home, 1, 9) && between(state.battingOrder?.away, 1, 9) &&
      (state.count === null || (between(state.count?.balls, 0, 3) && between(state.count?.strikes, 0, 2))) &&
      (state.playerBase === null || between(state.playerBase, 1, 3)) &&
      (state.running === null || (between(state.running?.base, 1, 3) && ['lead', 'rundown', 'readPitch'].includes(state.running?.phase))) &&
      isPitchFollowup(state.pitchFollowup) &&
      (state.scheduledEvent === null || typeof state.scheduledEvent === 'string'));
  }

  function unpack(data, roles) {
    if (data?.version !== version || !isState(data.current, roles) ||
      (data.previousHalf !== null && !isHalf(data.previousHalf)) || !Array.isArray(data.records)) return null;
    const { current, outcome, previousHalf, records } = data;
    if (records.some((record, index) => record?.sequence !== index + 1 || !between(record.round, 1) ||
      !Array.isArray(record.events) || !record.after || typeof record.display?.detail !== 'string' ||
      typeof record.display.action !== 'string')) return null;
    if (outcome === null) {
      if (current.sequence !== records.length || current.complete || current.outs > 2) return null;
      return { current: { ...current, records }, previousHalf };
    }
    const record = records.at(-1);
    if (!isState(outcome?.state, roles) || !isState(outcome.next, roles) ||
      !record || current.sequence !== records.length - 1 ||
      outcome.state.sequence !== records.length || outcome.next.sequence !== records.length ||
      typeof outcome.result?.detail !== 'string' || typeof outcome.action !== 'string' ||
      typeof outcome.halfEnded !== 'boolean' || typeof outcome.gameEnded !== 'boolean') return null;
    return { current: { ...current, records: records.slice(0, -1) }, previousHalf,
      outcome: { ...outcome, state: { ...outcome.state, records }, next: { ...outcome.next, records }, record } };
  }

  function pack({ current, outcome, previousHalf }) {
    const { records, ...state } = current;
    if (!outcome) return { version, current: state, records, previousHalf: previousHalf ?? null, outcome: null };
    const { records: nextRecords, ...next } = outcome.next;
    const { records: playedRecords, ...played } = outcome.state;
    const { result, action, halfEnded, gameEnded } = outcome;
    return { version, current: state, records: nextRecords, previousHalf: previousHalf ?? null,
      outcome: { next, state: played, result, action, halfEnded, gameEnded } };
  }

  function open(getStorage, roles) {
    return {
      read() {
        let token;
        try {
          token = getStorage().getItem(key);
        } catch {
          return { status: 'unavailable' };
        }
        if (token === null) return { status: 'missing', token };
        try {
          const checkpoint = unpack(JSON.parse(token), roles);
          if (checkpoint) return { status: 'ready', token, checkpoint };
        } catch {
          // Keep the stored data until the user starts a replacement game.
        }
        return { status: 'invalid', token };
      },
      write(checkpoint, expectedToken) {
        try {
          const storage = getStorage();
          const token = JSON.stringify(pack(checkpoint));
          if (storage.getItem(key) !== (expectedToken ?? null)) return { status: 'conflict' };
          storage.setItem(key, token);
          return { status: 'saved', token };
        } catch {
          return { status: 'unavailable' };
        }
      }
    };
  }
  return { open };
})();
if (typeof module !== 'undefined') module.exports = DiamondMatchSave;
