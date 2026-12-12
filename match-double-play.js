const DiamondDoublePlay = (() => {
  const duration = 2900;
  const previewDuration = 1420;
  const outAtSecond = .47;
  const outAtFirst = .88;
  const safeAtFirst = .80;
  const clamp = value => Math.max(0, Math.min(1, value));
  const interval = (time, start, end) => clamp((time - start) / (end - start));
  const ease = value => value * value * (3 - 2 * value);
  const burst = value => value * value * (2 - value);
  const mix = ([x, y], [endX, endY], t) => [x + (endX - x) * t, y + (endY - y) * t];
  function extend(start, end, distance) {
    return mix(start, end, 1 + distance / Math.hypot(end[0] - start[0], end[1] - start[1]));
  }

  const advance = (start, end, distance) => extend(end, start, -distance);

  function sample(geometry, progress, executing) {
    const { home, first, second, batter, fielders, pickup, slow } = geometry;
    const q = clamp(progress);
    const releaseSecond = .20;
    const releaseFirst = slow ? .71 : .66;
    const touchFirst = slow ? safeAtFirst : 1;
    const touchSecond = slow ? .55 : .67;
    const secondFeet = [second[0] + 9, second[1] - 7];
    const firstFeet = [first[0] + 11, first[1] - 8];
    const lead = mix(first, second, .11);
    const runnerEnd = mix(second, first, .085);
    const pickFeet = [pickup[0] - 4, pickup[1] + 11];
    const approach = burst(interval(q, .05, 1));
    const relayApproach = slow ? (executing ? .57 + .43 * ease(interval(q, 0, .38)) : .57 * ease(q))
      : executing ? 1 : ease(interval(q, .05, .96));

    const turn = executing ? ease(interval(q, outAtSecond + .025, releaseFirst - .025)) : 0;
    const relayPoint = mix(mix(fielders['2B'], secondFeet, relayApproach),
      advance(second, first, 18), turn);
    const shortstop = {
      id: 'SS', point: executing ? mix(pickFeet, advance(pickFeet, second, 9),
        ease(interval(q, .05, .31))) : mix(fielders.SS, pickFeet, approach),
      toward: executing ? second : pickup, gloveTarget: pickup,
      pose: executing ? q < releaseSecond ? 'throw' : q < .35 ? 'follow' : 'ready' : q > .7 ? 'field' : 'run',
      phase: executing ? interval(q, .045, releaseSecond) : q * .7,
      bend: executing ? 1 - ease(interval(q, 0, .13)) : ease(interval(q, .70, 1))
    };
    const relay = {
      id: '2B', point: relayPoint,
      toward: mix(pickup, first, turn),
      pose: relayApproach < .99 ? 'run' : !executing || q < outAtSecond ? 'receive'
        : q < outAtSecond + .08 ? 'pivot' : q < releaseFirst ? 'throw' : q < releaseFirst + .17 ? 'follow' : 'ready',
      phase: executing && q >= outAtSecond ? interval(q, outAtSecond + .06, releaseFirst) : q,
      plant: executing && q >= .40 && q < outAtSecond + .11 ? second : undefined
    };
    const stretch = executing ? ease(interval(q, .66, outAtFirst)) * (1 - .56 * ease(interval(q, outAtFirst, 1))) : 0;
    const receiver = {
      id: '1B', point: executing ? firstFeet : mix(fielders['1B'], firstFeet, ease(interval(q, .20, .93))),
      toward: second, pose: !executing && q < .92 ? 'run' : stretch ? 'stretch' : 'receive',
      phase: stretch, plant: executing && q >= .69 ? first : undefined
    };
    const runnerStart = slow ? .52 : .32;
    const batterStart = slow ? .50 : .24;
    const runnerTravel = executing ? runnerStart + (1 - runnerStart) * interval(q, 0, touchSecond) : runnerStart * burst(q);
    const batterTravel = executing ? batterStart + (1 - batterStart) * interval(q, 0, touchFirst) : batterStart * burst(q);
    const slide = executing ? ease(interval(q, touchSecond - .15, touchSecond)) : 0;
    const reachedFirst = executing && slow && q >= touchFirst;
    const batterEnd = slow ? first : mix(batter, first, .95);
    const runners = [
      { id: 'R1', runner: true, point: mix(lead, runnerEnd, runnerTravel), toward: second,
        phase: executing ? .7 + q * 1.25 : q * .7, slide, pose: slide ? 'slide' : 'run',
        front: executing && q >= touchSecond ? second : undefined },
      { id: 'B', runner: true, point: reachedFirst ? mix(first, extend(batter, first, 28), ease(interval(q, touchFirst, 1)))
        : mix(batter, batterEnd, batterTravel), toward: extend(batter, first, 40),
        phase: executing ? .7 + q * 1.25 : q * .7, plant: reachedFirst && q < touchFirst + .035 ? first : undefined,
        pose: !executing && q < .12 ? 'swing' : executing && q > .96 ? 'ready' : 'run' }
    ];
    let ball;
    if (!executing && q < 1) {
      ball = { point: mix(home, pickup, q * (2 - q)), height: Math.abs(Math.sin(q * Math.PI * 5)) * 8 * (1 - q) };
    } else if (!executing || q < releaseSecond) {
      ball = { owner: 'SS', transfer: executing ? ease(interval(q, .06, .15)) : 0 };
    } else if (q < outAtSecond) {
      ball = { from: 'SS', to: '2B', release: releaseSecond, arrival: outAtSecond, amount: interval(q, releaseSecond, outAtSecond), height: 12 };
    } else if (q < releaseFirst) {
      ball = { owner: '2B', transfer: ease(interval(q, outAtSecond + .06, releaseFirst - .045)) };
    } else if (q < outAtFirst) {
      ball = { from: '2B', to: '1B', release: releaseFirst, arrival: outAtFirst, amount: interval(q, releaseFirst, outAtFirst), height: 16 };
    } else {
      ball = { owner: '1B' };
    }
    const finished = executing && q >= outAtFirst;
    const outs = executing ? Number(q >= outAtSecond) + Number(finished && !slow) : 0;
    const label = !executing ? '地滚球 · 游击手接球' : q < releaseSecond ? '游击手接稳 · 收球换手'
      : q < outAtSecond ? '游击手传二垒' : q < releaseFirst ? '二垒封杀 · 转身传一垒'
        : reachedFirst ? '打者先踩一垒 · 只取得二垒封杀'
          : q < outAtFirst ? '二垒手传一垒' : '一垒接球 · 双杀完成';
    return { players: [shortstop, relay, receiver, ...runners], ball, outs, safeAtFirst: reachedFirst, label, finished };
  }

  return { sample, previewDuration, duration, safeAtFirst, outTimes: [outAtSecond, outAtFirst] };
})();
if (typeof module !== 'undefined') module.exports = DiamondDoublePlay;
