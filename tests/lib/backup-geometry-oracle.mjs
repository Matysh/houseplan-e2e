import assert from 'node:assert/strict';

const grid = 240n;
const gcd = (a, b) => b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b);
const rational = (n, d) => {
  const divisor = gcd(n, d);
  return [n / divisor, d / divisor];
};
const inputFactor = factor => {
  assert.ok(Number.isFinite(factor) && factor > 0);
  const match = /^(\d+)(?:\.(\d+))?$/.exec(String(factor));
  assert.ok(match, 'archived fixture declares an ordinary decimal cell size');
  const [, whole, decimal = ''] = match;
  return rational(BigInt(whole + decimal), 10n ** BigInt(decimal.length));
};

/** Independent physical oracle: preserve IDs and all graph relations; convert
 * the two exact ordinate fractions by the known archived cell size. */
export function physicalBackupPoint(point, factor) {
  const [mul, div] = inputFactor(factor);
  const [tag, ...raw] = point;
  assert.ok((tag === 'l' && raw.length === 2) || (tag === 'q' && raw.length === 4));
  const ints = raw.map(BigInt);
  const [x, xden, y, yden] = tag === 'l' ? [ints[0], grid, ints[1], grid] : ints;
  const a = rational(x * mul, xden * div), b = rational(y * mul, yden * div);
  if ((a[0] * grid) % a[1] === 0n && (b[0] * grid) % b[1] === 0n)
    return ['l', String((a[0] * grid) / a[1]), String((b[0] * grid) / b[1])];
  return ['q', ...a.map(String), ...b.map(String)];
}

function compatibilityKey(a, b) {
  const quantize = value => Math.round(value * Number(grid)) / Number(grid);
  // Show the exact endpoint for midpoint ties even if a JSON float's
  // decimal representation lies within the endpoint storage noise.
  const nearGrid = value => Math.abs(quantize(value) - value) < 1e-9 ? quantize(value) : value;
  const x = a.map(nearGrid), y = b.map(nearGrid);
  let dx = y[0] - x[0], dy = y[1] - x[1];
  if (dx < -1e-12 || (Math.abs(dx) <= 1e-12 && dy < 0)) { dx = -dx; dy = -dy; }
  const angle = Math.atan2(dy, dx);
  const bucket = Math.round((angle < 0 ? angle + Math.PI : angle) * 1800) / 1800;
  const center = x.map((value, i) => quantize((value + y[i]) / 2).toFixed(6));
  return `${center.join(',')}@${bucket.toFixed(4)}`;
}

function exactPointNumbers(point) {
  const [tag,...raw]=point;
  const ints=raw.map(BigInt);
  const [x,xden,y,yden]=tag==='l'?[ints[0],grid,ints[1],grid]:ints;
  // Decimal conversion rounds once. Multiplying the historical projected
  // double (or rounding numerator and denominator separately) changes its
  // last bit, which the wire's exact projection contract rejects.
  const decimal=(n,d)=>{
    const digits=50n, unit=10n**digits;
    const scaled=(n<0n?-n:n)*unit/d;
    return Number(`${n<0n?'-':''}${scaled/unit}.${String(scaled%unit).padStart(Number(digits),'0')}`);
  };
  return [decimal(x,xden),decimal(y,yden)];
}

export function physicalBackupGeometry(source, factor) {
  if (factor === 1) return structuredClone(source);
  assert.ok(source.plan_graph, 'the frozen current-model witness must carry its exact graph');
  const graph=structuredClone(source.plan_graph);
  graph.nodes=graph.nodes.map(node=>({...node,p:physicalBackupPoint(node.p,factor)}));
  const point=new Map(graph.nodes.map(row=>[row.id,exactPointNumbers(row.p)]));
  const edge=new Map(graph.edges.map(row=>[`${row.kind}:${row.id}`,row]));
  const cycles=new Map(graph.rooms.map(row=>[row.room,row.edges]));
  const carriers=(kind,rows)=>rows?.map(row=>{
    const hit=edge.get(`${kind}:${row.id}`);
    assert.ok(hit,`projection carrier ${kind}:${row.id} exists in the source graph`);
    return {...row,a:point.get(hit.from),b:point.get(hit.to)};
  });
  const segments=carriers('wall',source.wall_segments);
  const solid=segments.filter(row=>row.cm>0);
  assert.equal(solid.length,source.walls.length);
  return {
    rooms:source.rooms.map(room=>{
      const cycle=cycles.get(room.id);
      assert.deepEqual(cycle.map(step=>step.id),room.wall_ids);
      return {...room,poly:cycle.map(step=>{
        const hit=edge.get(`${step.kind}:${step.id}`);
        return point.get(step.reverse?hit.to:hit.from);
      })};
    }),
    wall_segments:segments,
    partitions:carriers('partition',source.partitions),
    walls:source.walls.map((wall,i)=>{
      const {a,b}=solid[i];
      return {...wall,a,b,...(wall.key!==undefined?{key:compatibilityKey(a,b)}:{})};
    }),
    plan_graph:graph,
  };
}

/** Graph coordinates are exact strings; only numeric projections get a small
 * IEEE-754 allowance when the order of rational-to-float conversion differs. */
export function assertPhysicalBackupGeometry(actual, expected) {
  const adapt = (value, wanted, path = 'geometry') => {
    if (typeof value === 'number' && typeof wanted === 'number' && !path.includes('.plan_graph.')) {
      if (path.endsWith('.cm')) return value;
      assert.ok(Math.abs(value-wanted) <= 4*Number.EPSILON*Math.max(1,Math.abs(wanted)),
        `${path}: ${value} != ${wanted}`);
      return wanted;
    }
    if (Array.isArray(value) && Array.isArray(wanted)) {
      assert.equal(value.length,wanted.length,path);
      return value.map((v,i)=>adapt(v,wanted[i],`${path}.${i}`));
    }
    if (value && wanted && typeof value==='object' && typeof wanted==='object') {
      assert.deepEqual(Object.keys(value).sort(),Object.keys(wanted).sort(),path);
      return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,adapt(v,wanted[k],`${path}.${k}`)]));
    }
    return value;
  };
  assert.deepEqual(adapt(actual,expected),expected);
}
