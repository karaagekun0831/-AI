//! テトリスAIの探索部分 (WebAssembly)。盤面は 24段×10列 のビット列。
use std::ptr::addr_of_mut;

const H: i32 = 24;
const FULL: u32 = 1023;
type Board = [u32; 24];
type Cells = [(i32, i32); 4];
// ミノ番号: I J L O S T Z
const BASE: [Cells; 7] = [
    [(0,1),(1,1),(2,1),(3,1)], [(0,0),(0,1),(1,1),(2,1)], [(2,0),(0,1),(1,1),(2,1)],
    [(1,0),(2,0),(1,1),(2,1)], [(1,0),(2,0),(0,1),(1,1)], [(1,0),(0,1),(1,1),(2,1)],
    [(0,0),(1,0),(1,1),(2,1)]];
const T: usize = 5;
type Kick = [[(i32, i32); 5]; 4];
const KICK: Kick = [
    [(0,0),(-1,0),(-1,1),(0,-2),(-1,-2)], [(0,0),(1,0),(1,-1),(0,2),(1,2)],
    [(0,0),(1,0),(1,1),(0,-2),(1,-2)], [(0,0),(-1,0),(-1,-1),(0,2),(-1,2)]];
const IKICK: Kick = [
    [(0,0),(-2,0),(1,0),(-2,-1),(1,2)], [(0,0),(-1,0),(2,0),(-1,2),(2,-1)],
    [(0,0),(2,0),(-1,0),(2,1),(-1,-2)], [(0,0),(1,0),(-2,0),(1,-2),(-2,1)]];

fn shape_of(p: usize, r: usize) -> Cells {
    let mut c = BASE[p];
    if p == 3 { return c; }
    let n = if p == 0 { 4 } else { 3 };
    for _ in 0..r { for q in c.iter_mut() { *q = (n - 1 - q.1, q.0); } }
    c
}
fn filled(b: &Board, x: i32, y: i32) -> bool {
    x < 0 || x >= 10 || y >= H || (y >= 0 && b[y as usize] >> x & 1 == 1)
}
fn hit(b: &Board, s: &Cells, x: i32, y: i32) -> bool {
    s.iter().any(|&(cx, cy)| y + cy < 0 || filled(b, x + cx, y + cy))
}

#[derive(Clone, Copy)]
struct Place { cells: Cells, tspin: bool }

fn places(b: &Board, p: usize) -> Vec<Place> {
    let shapes: [Cells; 4] = [shape_of(p,0), shape_of(p,1), shape_of(p,2), shape_of(p,3)];
    let mut out: Vec<Place> = Vec::with_capacity(64);
    if hit(b, &shapes[0], 3, 2) { return out; }
    let id = |r: usize, x: i32, y: i32, s: bool| ((((y + 4) * 16 + x + 4) as usize * 4 + r) * 2) + s as usize;
    let mut seen = vec![false; 32 * 16 * 8];
    let mut stack = vec![(0usize, 3i32, 2i32, false)];
    seen[id(0, 3, 2, false)] = true;
    while let Some((r, x, y, spun)) = stack.pop() {
        let mut next: [Option<(usize, i32, i32, bool)>; 5] = [None; 5];
        if !hit(b, &shapes[r], x - 1, y) { next[0] = Some((r, x - 1, y, false)); }
        if !hit(b, &shapes[r], x + 1, y) { next[1] = Some((r, x + 1, y, false)); }
        if !hit(b, &shapes[r], x, y + 1) {
            next[2] = Some((r, x, y + 1, false));
        } else {
            let mut cells = shapes[r];
            for c in cells.iter_mut() { *c = (c.0 + x, c.1 + y); }
            cells.sort_unstable();
            let corners = [(0,0),(2,0),(0,2),(2,2)].iter().filter(|&&(i,j)| filled(b, x+i, y+j)).count();
            let tspin = p == T && spun && corners >= 3;
            if !out.iter().any(|o| o.cells == cells && o.tspin == tspin) { out.push(Place { cells, tspin }); }
        }
        if p != 3 {
            for (slot, d) in [(3usize, 1i32), (4, -1)] {
                let nr = ((r as i32 + d + 4) % 4) as usize;
                let table = if p == 0 { &IKICK } else { &KICK };
                for &(kx, ky) in table[if d == 1 { r } else { nr }].iter() {
                    let (kx, ky) = if d == 1 { (kx, ky) } else { (-kx, -ky) };
                    if !hit(b, &shapes[nr], x + kx, y - ky) { next[slot] = Some((nr, x + kx, y - ky, true)); break; }
                }
            }
        }
        for s in next.iter().flatten() {
            let k = id(s.0, s.1, s.2, s.3);
            if !seen[k] { seen[k] = true; stack.push(*s); }
        }
    }
    out
}

fn lock(b: &Board, cells: &Cells) -> (Board, i32) {
    let mut t = *b;
    for &(x, y) in cells { t[y as usize] |= 1 << x; }
    let mut out = [0u32; 24];
    let (mut w, mut n) = (23i32, 0);
    for y in (0..24).rev() {
        if t[y] == FULL { n += 1; } else { out[w as usize] = t[y]; w -= 1; }
    }
    (out, n)
}

const REN: [i32; 12] = [0,0,1,1,2,2,3,3,4,4,4,5];
fn attack(n: i32, tspin: bool, b2b: bool, ren: i32, b: &Board) -> (i32, bool, i32) {
    if n == 0 { return (0, b2b, -1); }
    let ren = ren + 1;
    let hard = tspin || n == 4;
    let mut a = if tspin { n * 2 } else { [0,0,1,2,4][n as usize] };
    a += (hard && b2b) as i32 + REN[ren.min(11) as usize];
    if b.iter().all(|&r| r == 0) { a = 10; }
    (a, hard, ren)
}

fn holes(b: &Board) -> (f32, f32) {
    let (mut h, mut cov) = (0, 0);
    for x in 0..10 {
        let mut depth = 0;
        for y in 0..24 {
            if b[y] >> x & 1 == 1 { depth += 1; }
            else if depth > 0 { h += 1; cov += depth; }
        }
    }
    (h as f32, cov as f32)
}

fn shape_score(b: &Board, w: &[f32; 13]) -> f32 {
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    let well = (0..10).min_by_key(|&x| h[x]).unwrap();
    let hs: Vec<i32> = (0..10).filter(|&x| x != well).map(|x| h[x]).collect();
    let bump: i32 = hs.windows(2).map(|p| (p[0] - p[1]).abs()).sum();
    let mx = *h.iter().max().unwrap();
    let mut trans = 0;
    for y in (24 - mx) as usize..24 {
        let v = (b[y] << 1) | 1 | 2048;
        trans += ((v ^ (v >> 1)) & 2047).count_ones();
    }
    let (ho, cov) = holes(b);
    w[0] * h.iter().sum::<i32>() as f32 + w[1] * ho + w[2] * cov + w[3] * bump as f32
        + w[4] * ((mx - 10).max(0).pow(2)) as f32 + w[5] * trans as f32
}

/// T-Spinの形を探し、(点数, 撃った後の盤面) を返す
fn tslot(b: &Board) -> (f32, Board) {
    let mut best = (0.0f32, *b);
    for y in 1..22usize {
        for x in 0..8usize {
            let (s, c, a, d) = (7u32 << x, 2u32 << x, b[y + 1], b[y + 2]);
            if a & s != 0 || d & c != 0 || b[y] & c != 0 || d >> x & 1 == 0 || d >> (x + 2) & 1 == 0 { continue; }
            let (l, r) = (b[y] >> x & 1 == 1, b[y] >> (x + 2) & 1 == 1);
            if l && r { continue; }
            if (l || r) && b[y - 1] >> (if l { x + 2 } else { x }) & 1 == 1 { continue; }
            let fill = (a.count_ones() + d.count_ones()) as f32 / 16.0;
            let (mut v, mut after) = (fill * fill * 3.0, *b);
            if l || r {
                let (x, y) = (x as i32, y as i32);
                let (nb, n) = lock(b, &[(x, y+1), (x+1, y+1), (x+2, y+1), (x+1, y+2)]);
                after = nb;
                v = if n == 2 { 11.0 } else { fill * fill * 7.0 };
            }
            if v > best.0 { best = (v, after); }
        }
    }
    best
}
fn tst(b: &Board) -> bool {
    b.iter().filter(|r| r.count_ones() >= 8).count() >= 3
        && places(b, T).iter().any(|m| m.tspin && lock(b, &m.cells).1 == 3)
}
fn well(b: &Board) -> f32 {
    let (mut col, mut n) = (0, 0);
    for y in (0..24).rev() {
        let e = FULL ^ b[y];
        if n >= 4 || e == 0 || e & (e - 1) != 0 || (col != 0 && e != col) { break; }
        col = e; n += 1;
    }
    n as f32 * 2.0
}
/// 一番上の穴を掘り出すまでに、上に積もっているブロックの数
fn dig_cost(b: &Board) -> u32 {
    let mut above = 0u32;
    let mut cells = 0;
    for y in 0..24 {
        if above & !b[y] & FULL != 0 {
            return cells;
        }
        above |= b[y];
        cells += b[y].count_ones();
    }
    0
}
/// REN用: 右4列を空けて左6列を積む
fn ren_score(b: &Board, lines: i32, ren: i32, fire: bool) -> f32 {
    let ready = b.iter().filter(|&&r| r & 63 == 63).count() as f32;
    let res: u32 = b.iter().map(|r| (r >> 6).count_ones()).sum();
    let off = (res as f32 - 3.0).abs();
    if fire { return (ren + 1) as f32 * 30.0 + ready * 4.0 - off * 3.0; }
    let mut left = [0u32; 24];
    for y in 0..24 { left[y] = b[y] & 63 | (FULL ^ 63); }
    let cells: u32 = b.iter().map(|r| (r & 63).count_ones()).sum();
    ready * 5.0 + cells as f32 * 1.5 - holes(&left).0 * 30.0 - off * 6.0 - if lines > 0 { 25.0 } else { 0.0 }
}

struct Ctx { dig: bool, bag: i32, push: f32, wait: bool, ren: i32, w: [f32; 13] }
#[derive(Clone, Copy)]
struct Node { score: f32, rew: f32, b: Board, cur: Option<usize>, hold: Option<usize>, i: usize, b2b: bool, ren: i32, first: Option<(Place, bool)> }

fn expand(n: &Node, next: &[usize], c: &Ctx, out: &mut Vec<Node>) {
    let w = &c.w;
    let Some(cur) = n.cur else { return };
    let mut choices = vec![(cur, n.hold, n.i, false)];
    if let Some(h) = n.hold { choices.push((h, Some(cur), n.i, true)); }
    else if n.i < next.len() { choices.push((next[n.i], Some(cur), n.i + 1, true)); }
    for (p, hold, i, used) in choices {
        for m in places(&n.b, p) {
            if m.cells.iter().all(|q| q.1 < 4) { continue; }
            let (nb, l) = lock(&n.b, &m.cells);
            let (a, b2b, ren) = attack(l, m.tspin, n.b2b, n.ren, &nb);
            let af = a as f32;
            let mut rew = n.rew + w[6] * af + if l > 0 && a == 0 && !c.dig { w[7] } else { 0.0 };
            if c.ren == 0 {
                rew += w[6] * af * 0.8 + if l == 4 { 4.0 } else { 0.0 };
                let low = nb.iter().filter(|&&r| r != 0).count() < 13;
                if l > 0 && l < 4 && !m.tspin && low && !c.dig { rew -= 5.0; }
                // 掘りREN: お邪魔があるときは、消しをつなげるほど高く評価する
                if c.dig && l > 0 { rew += (ren + 1) as f32 * 4.0; }
                if p == T {
                    if m.tspin && l > 0 { rew += 5.0 * l as f32 - holes(&nb).0 * 1.5; }
                    else { rew += w[9] - 4.0; }
                }
            }
            if n.first.is_none() {
                if c.wait && l > 0 && !m.tspin { rew -= 6.0; }
                rew += af * c.push;
            }
            let score = if c.ren > 0 {
                rew + ren_score(&nb, l, ren, c.ren == 2)
            } else {
                // 中盤の形: 撃った後の地形で評価し、STSDやDTも加点
                let (v, after) = tslot(&nb);
                let mut s = rew + shape_score(&after, w) + v + well(&nb);
                if v >= 11.0 {
                    s += tslot(&after).0 * 0.8;
                    if tst(&after) { s += 8.0; }
                }
                if n.first.is_none() && l == 0 && tst(&nb) { s += 14.0; }
                s += w[10] * nb.iter().filter(|r| r.count_ones() >= 8).count() as f32;
                if n.b2b && !b2b { s += w[11]; }
                s += w[12] * dig_cost(&nb) as f32;
                s + if b2b { w[8] } else { 0.0 } + if hold == Some(T) { 3.0 } else { 0.0 }
            };
            out.push(Node { score, rew, b: nb, cur: next.get(i).copied(), hold, i: i + 1, b2b, ren,
                first: n.first.or(Some((m, used))) });
        }
    }
}

fn think(start: Node, next: &[usize], depth: usize, width: usize, c: &Ctx) -> Option<(Place, bool)> {
    let mut beam = vec![start];
    let mut best = None;
    for _ in 0..depth {
        let mut out: Vec<Node> = Vec::new();
        for n in &beam { expand(n, next, c, &mut out); }
        if out.is_empty() { break; }
        out.sort_unstable_by(|a, b| b.score.total_cmp(&a.score));
        let mut seen = std::collections::HashSet::new();
        out.retain(|n| seen.insert((n.b, n.cur, n.hold, n.i, n.b2b, n.ren)));
        out.truncate(width);
        best = out[0].first;
        beam = out;
    }
    // 7種1巡: NEXTの次に来る可能性があるミノで、平均が一番良い手を選ぶ
    if c.bag != 0 && depth > next.len() {
        let mut top = f32::MIN;
        for n in beam.iter().take(8) {
            let (mut sum, mut count) = (0.0f32, 0);
            for p in 0..7 {
                if c.bag >> p & 1 == 0 { continue; }
                let mut child = *n;
                child.cur = Some(p);
                child.i = next.len();
                let mut out = Vec::new();
                expand(&child, next, c, &mut out);
                sum += out.iter().map(|o| o.score).fold(n.score - 100.0, f32::max);
                count += 1;
            }
            if count > 0 && sum / count as f32 > top { top = sum / count as f32; best = n.first; }
        }
    }
    best
}

// JSとのやり取り用の領域
static mut IO: [i32; 64] = [0; 64];
#[no_mangle]
pub extern "C" fn io_ptr() -> *mut i32 { addr_of_mut!(IO) as *mut i32 }

#[no_mangle]
pub extern "C" fn search() {
    let io = unsafe { &mut *addr_of_mut!(IO) };
    let mut b = [0u32; 24];
    for y in 0..24 { b[y] = io[y] as u32; }
    let piece = |v: i32| if (0..7).contains(&v) { Some(v as usize) } else { None };
    let next: Vec<usize> = (0..io[26].clamp(0, 5) as usize).filter_map(|k| piece(io[27 + k])).collect();
    let mut w = [0.0f32; 13];
    for k in 0..10 { w[k] = io[39 + k] as f32 / 1000.0; }
    for k in 0..3 { w[10 + k] = io[61 + k] as f32 / 1000.0; }
    let dig = b.iter().filter(|r| r.count_ones() == 9).count() >= 3;
    let c = Ctx { dig, bag: io[60], push: io[36] as f32, wait: io[37] != 0, ren: io[38], w };
    let start = Node { score: 0.0, rew: 0.0, b, cur: piece(io[24]), hold: piece(io[25]), i: 0, b2b: io[32] != 0, ren: io[33], first: None };
    match think(start, &next, io[34].max(1) as usize, io[35].max(1) as usize, &c) {
        Some((m, used)) => {
            io[50] = 1; io[51] = used as i32; io[52] = m.tspin as i32;
            for k in 0..4 { io[53 + k * 2] = m.cells[k].0; io[54 + k * 2] = m.cells[k].1; }
        }
        None => io[50] = 0,
    }
}
