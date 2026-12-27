importScripts('engine.js');
onmessage = e => postMessage({ id: e.data.id, move: Chess.best(e.data.state, e.data.level, e.data.seen) });
