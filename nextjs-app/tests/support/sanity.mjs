/** Sanity in memory: the site's real queries run against these documents. */
import { evaluate, parse } from 'groq-js';

export const store = new Map();
/** Every write asked for, so a test can say none was. */
export const writes = [];
let rev = 0;
export function seed(...docs) {
  store.clear();
  writes.length = 0;
  for (const d of docs) store.set(d._id, { _rev: `r${++rev}`, ...d });
}

async function fetch(query, params = {}) {
  const tree = parse(query, { params });
  return (await evaluate(tree, { dataset: [...store.values()], params })).get();
}

function patch(id) {
  const ops = [];
  let needs = null;
  const p = {
    set: (o) => (ops.push((d) => Object.assign(d, o)), p),
    setIfMissing: (o) => (ops.push((d) => Object.entries(o).forEach(([k, v]) => (d[k] ??= v))), p),
    unset: (keys) => (ops.push((d) => keys.forEach((k) => delete d[k])), p),
    append: (key, items) => (ops.push((d) => d[key].push(...items)), p),
    ifRevisionId: (r) => ((needs = r), p),
    commit: async () => {
      writes.push(id);
      const doc = store.get(id);
      if (!doc) throw Object.assign(new Error('Not found'), { statusCode: 404 });
      if (needs && needs !== doc._rev) throw Object.assign(new Error('Changed since'), { statusCode: 409 });
      ops.forEach((op) => op(doc));
      doc._rev = `r${++rev}`;
      return doc;
    },
  };
  return p;
}

const put = async (doc, keep) => {
  writes.push(doc._id);
  if (!(keep && store.has(doc._id))) store.set(doc._id, { _rev: `r${++rev}`, ...doc });
  return store.get(doc._id);
};
const fake = {
  fetch,
  patch,
  create: (doc) => put(doc, false),
  createIfNotExists: (doc) => put(doc, true),
  delete: async (id) => (writes.push(id), store.delete(id)),
};
export { fake as writeClient, fake as clientNoCdn, fake as client };
