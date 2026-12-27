// Chess rules + computer player. Board: 64 cells, 0 = a8. Pieces: "aP" style → team 'a' (moves first) or 'z'.
(function (root) {
  const N = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const D = [[-1,-1],[-1,1],[1,-1],[1,1]], O = [[-1,0],[1,0],[0,-1],[0,1]], K = D.concat(O);
  const other = t => t === 'a' ? 'z' : 'a';
  const on = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  function start() {
    const b = Array(64).fill(null), back = 'rnbqkbnr';
    for (let c = 0; c < 8; c++) {
      b[c] = 'z' + back[c]; b[8 + c] = 'zp'; b[48 + c] = 'ap'; b[56 + c] = 'a' + back[c];
    }
    return { b, turn: 'a', castle: { aK: true, aQ: true, zK: true, zQ: true }, ep: -1, half: 0 };
  }

  function attacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const is = (rr, cc, types) => on(rr, cc) && b[rr*8+cc] && b[rr*8+cc][0] === by && types.includes(b[rr*8+cc][1]);
    const pr = by === 'a' ? r + 1 : r - 1;
    if (is(pr, c - 1, 'p') || is(pr, c + 1, 'p')) return true;
    for (const [dr, dc] of N) if (is(r+dr, c+dc, 'n')) return true;
    for (const [dr, dc] of K) if (is(r+dr, c+dc, 'k')) return true;
    for (const [dirs, types] of [[D, 'bq'], [O, 'rq']])
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (on(rr, cc)) {
          const p = b[rr*8+cc];
          if (p) { if (p[0] === by && types.includes(p[1])) return true; break; }
          rr += dr; cc += dc;
        }
      }
    return false;
  }
  const inCheck = (s, t = s.turn) => attacked(s.b, s.b.indexOf(t + 'k'), other(t));

  function pseudo(s) {
    const { b, turn } = s, out = [];
    for (let from = 0; from < 64; from++) {
      const p = b[from];
      if (!p || p[0] !== turn) continue;
      const r = from >> 3, c = from & 7, t = p[1];
      const add = (to, extra) => out.push(Object.assign({ from, to }, extra));
      if (t === 'p') {
        const d = turn === 'a' ? -1 : 1, home = turn === 'a' ? 6 : 1, last = turn === 'a' ? 0 : 7;
        const push = (to, extra) => {
          if ((to >> 3) === last) for (const promo of 'qrbn') add(to, Object.assign({ promo }, extra));
          else add(to, extra);
        };
        const f = from + d * 8;
        if (on(r + d, c) && !b[f]) {
          push(f);
          if (r === home && !b[f + d*8]) add(f + d*8, { double: true });
        }
        for (const dc of [-1, 1]) {
          if (!on(r + d, c + dc)) continue;
          const to = f + dc;
          if (b[to] && b[to][0] !== turn) push(to);
          else if (to === s.ep) add(to, { enpassant: true });
        }
      } else if (t === 'n' || t === 'k') {
        for (const [dr, dc] of (t === 'n' ? N : K)) {
          const rr = r + dr, cc = c + dc;
          if (on(rr, cc) && (!b[rr*8+cc] || b[rr*8+cc][0] !== turn)) add(rr*8+cc);
        }
        if (t === 'k') {
          const home = turn === 'a' ? 60 : 4, foe = other(turn);
          if (from === home && !attacked(b, home, foe)) {
            if (s.castle[turn+'K'] && b[home+3] === turn+'r' && !b[home+1] && !b[home+2] &&
                !attacked(b, home+1, foe)) add(home+2, { castle: 'K' });
            if (s.castle[turn+'Q'] && b[home-4] === turn+'r' && !b[home-1] && !b[home-2] && !b[home-3] &&
                !attacked(b, home-1, foe)) add(home-2, { castle: 'Q' });
          }
        }
      } else {
        for (const [dr, dc] of (t === 'b' ? D : t === 'r' ? O : K)) {
          let rr = r + dr, cc = c + dc;
          while (on(rr, cc)) {
            const q = b[rr*8+cc];
            if (!q) add(rr*8+cc);
            else { if (q[0] !== turn) add(rr*8+cc); break; }
            rr += dr; cc += dc;
          }
        }
      }
    }
    return out;
  }

  function apply(s, m) {
    const b = s.b.slice(), p = b[m.from], t = s.turn, castle = Object.assign({}, s.castle);
    let captured = b[m.to];
    b[m.to] = m.promo ? t + m.promo : p; b[m.from] = null;
    if (m.enpassant) { const x = m.to + (t === 'a' ? 8 : -8); captured = b[x]; b[x] = null; }
    if (m.castle) {
      const [rf, rt] = m.castle === 'K' ? [m.from+3, m.from+1] : [m.from-4, m.from-1];
      b[rt] = b[rf]; b[rf] = null;
    }
    if (p[1] === 'k') castle[t+'K'] = castle[t+'Q'] = false;
    for (const [sq, key] of [[63,'aK'],[56,'aQ'],[7,'zK'],[0,'zQ']])
      if (m.from === sq || m.to === sq) castle[key] = false;
    return {
      b, turn: other(t), castle, captured,
      ep: m.double ? (m.from + m.to) / 2 : -1,
      half: (p[1] === 'p' || captured) ? 0 : s.half + 1
    };
  }

  function legal(s) {
    return pseudo(s).filter(m => { const n = apply(s, m); return !inCheck(n, s.turn); });
  }

  const key = s => {
    // en passant only counts for repetition when a capture is really possible
    const ep = s.ep >= 0 && legal(s).some(m => m.enpassant) ? s.ep : -1;
    return s.b.map(x => x || '.').join('') + s.turn + Object.values(s.castle).map(Number).join('') + ep;
  };

  function insufficient(b) {
    const rest = b.map((p, i) => p && p[1] !== 'k' ? { t: p[1], sq: ((i >> 3) + i) % 2 } : null).filter(Boolean);
    if (!rest.length) return true;
    if (rest.length === 1 && 'bn'.includes(rest[0].t)) return true;
    return rest.every(x => x.t === 'b' && x.sq === rest[0].sq);
  }

  // ---- computer player ----
  const V = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  function evaluate(s) {
    let v = 0;
    for (let i = 0; i < 64; i++) {
      const p = s.b[i]; if (!p) continue;
      const r = i >> 3, c = i & 7, t = p[1];
      const centre = 6 - (Math.abs(r - 3.5) + Math.abs(c - 3.5));
      let x = V[t];
      if (t === 'n' || t === 'b') x += centre * 8;
      else if (t === 'q') x += centre * 2;
      else if (t === 'p') { const adv = p[0] === 'a' ? 6 - r : r - 1; x += adv * adv * 3 + centre * 3; }
      else if (t === 'k') x -= centre * (s.b.filter(Boolean).length > 12 ? 10 : -8);
      v += p[0] === s.turn ? x : -x;
    }
    return v;
  }
  const order = (s, ms) => ms.sort((a, b) => score(b) - score(a));
  function score(m) { return (m.gain || 0) * 10 - (m.piece || 0) + (m.promo ? 800 : 0); }
  function tag(s, ms) {
    for (const m of ms) { m.gain = s.b[m.to] ? V[s.b[m.to][1]] : 0; m.piece = m.gain ? V[s.b[m.from][1]] / 100 : 0; }
    return order(s, ms);
  }

  function quiet(s, alpha, beta, depth) {
    const stand = evaluate(s);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (depth === 0) return alpha;
    for (const m of tag(s, pseudo(s).filter(m => s.b[m.to]))) {
      const n = apply(s, m);
      if (inCheck(n, s.turn)) continue;
      const v = -quiet(n, -beta, -alpha, depth - 1);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function search(s, depth, alpha, beta, ply) {
    if (depth === 0) return quiet(s, alpha, beta, 4);
    let any = false;
    for (const m of tag(s, pseudo(s))) {
      const n = apply(s, m);
      if (inCheck(n, s.turn)) continue;
      any = true;
      const v = -search(n, depth - 1, -beta, -alpha, ply + 1);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    if (!any) return inCheck(s) ? -100000 + ply : 0;
    return alpha;
  }

  // level 1: playful beginner, 2: sensible, 3: strong
  function best(s, level, seen = {}) {
    const moves = tag(s, legal(s));
    if (level === 1 && Math.random() < 0.45) return moves[Math.floor(Math.random() * moves.length)];
    const depth = level === 3 ? 3 : level === 2 ? 2 : 1;
    let top = -Infinity, pick = moves[0];
    for (const m of moves) {
      const n = apply(s, m);
      let v = -search(n, depth - 1, -Infinity, Infinity, 1);
      if (seen[key(n)]) v -= 60;
      v += Math.random() * (level === 1 ? 120 : 8);
      if (v > top) { top = v; pick = m; }
    }
    return pick;
  }

  const api = { start, legal, apply, inCheck, key, insufficient, best, other };
  if (typeof module !== 'undefined') module.exports = api; else root.Chess = api;
})(typeof self !== 'undefined' ? self : this);
