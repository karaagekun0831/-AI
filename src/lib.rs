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
type Mask = [u32; 4];
fn mask(s: &Cells) -> Mask {
    let mut m = [0u32; 4];
    for &(x, y) in s { m[y as usize] |= 1 << x; }
    m
}
fn hit(b: &Board, m: &Mask, x: i32, y: i32) -> bool {
    for i in 0..4 {
        let mut r = m[i];
        if r == 0 { continue; }
        if x >= 0 { r <<= x; } else {
            if r & ((1 << -x) - 1) != 0 { return true; }
            r >>= -x;
        }
        let yy = y + i as i32;
        if r & !FULL != 0 || yy < 0 || yy >= H || b[yy as usize] & r != 0 { return true; }
    }
    false
}

#[derive(Clone, Copy)]
struct Place { cells: Cells, tspin: bool, mini: bool }

fn places(b: &Board, p: usize) -> Vec<Place> {
    let shapes: [Cells; 4] = [shape_of(p,0), shape_of(p,1), shape_of(p,2), shape_of(p,3)];
    let masks: [Mask; 4] = [mask(&shapes[0]), mask(&shapes[1]), mask(&shapes[2]), mask(&shapes[3])];
    let mut out: Vec<Place> = Vec::with_capacity(64);
    if hit(b, &masks[0], 3, 2) { return out; }
    let id = |r: usize, x: i32, y: i32, s: u8| ((((y + 4) * 16 + x + 4) as usize * 4 + r) * 3) + s as usize;
    let mut seen = vec![false; 32 * 16 * 12];
    let mut stack = vec![(0usize, 3i32, 2i32, 0u8)];
    seen[id(0, 3, 2, 0)] = true;
    while let Some((r, x, y, spun)) = stack.pop() {
        let mut next: [Option<(usize, i32, i32, u8)>; 5] = [None; 5];
        if !hit(b, &masks[r], x - 1, y) { next[0] = Some((r, x - 1, y, 0)); }
        if !hit(b, &masks[r], x + 1, y) { next[1] = Some((r, x + 1, y, 0)); }
        if !hit(b, &masks[r], x, y + 1) {
            next[2] = Some((r, x, y + 1, 0));
        } else {
            let mut cells = shapes[r];
            for c in cells.iter_mut() { *c = (c.0 + x, c.1 + y); }
            cells.sort_unstable();
            let corners = [(0,0),(2,0),(0,2),(2,2)].iter().filter(|&&(i,j)| filled(b, x+i, y+j)).count();
            let front = [[(0,0),(2,0)], [(2,0),(2,2)], [(0,2),(2,2)], [(0,0),(0,2)]][r].iter().all(|&(i,j)| filled(b, x+i, y+j));
            let tspin = p == T && spun > 0 && corners >= 3 && (front || spun == 2);
            let mini = p == T && spun > 0 && corners >= 3 && !tspin;
            if !out.iter().any(|o| o.cells == cells && o.tspin == tspin && o.mini == mini) { out.push(Place { cells, tspin, mini }); }
        }
        if p != 3 {
            for (slot, d) in [(3usize, 1i32), (4, -1)] {
                let nr = ((r as i32 + d + 4) % 4) as usize;
                let table = if p == 0 { &IKICK } else { &KICK };
                for (k, &(kx, ky)) in table[if d == 1 { r } else { nr }].iter().enumerate() {
                    let (kx, ky) = if d == 1 { (kx, ky) } else { (-kx, -ky) };
                    if !hit(b, &masks[nr], x + kx, y - ky) { next[slot] = Some((nr, x + kx, y - ky, if k == 4 { 2 } else { 1 })); break; }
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
fn attack(n: i32, tspin: bool, mini: bool, b2b: bool, ren: i32, b: &Board) -> (i32, bool, i32) {
    if n == 0 { return (0, b2b, -1); }
    let ren = ren + 1;
    let hard = tspin || mini || n == 4;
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

fn shape_score(b: &Board, w: &[f32; 48]) -> f32 {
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
    w[0] * (h.iter().sum::<i32>() as f32 * 0.1 + h.iter().map(|&v| (v - 10).max(0)).sum::<i32>() as f32 * 3.0) + w[1].min(-4.0) * 1.4 * ho + w[2].min(-0.6) * 2.0 * cov + w[3].min(-0.4) * 1.4 * bump as f32
        + w[4].min(-0.3) * ((mx - 11).max(0).pow(2) * 4) as f32 + w[5] * trans as f32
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
                if n == 2 || fill >= 0.75 { after = nb; }
                v = if n == 2 { 11.0 } else { fill * fill * 4.0 };
            }
            if v > best.0 { best = (v, after); }
        }
    }
    best
}

/// パフェ探索: 残り rows 段をちょうど埋める置き方を深さ優先で探す
fn pc_dfs(b: &Board, cur: usize, hold: Option<usize>, i: usize, rows: i32, next: &[usize],
          failed: &mut std::collections::HashSet<(Board, usize, Option<usize>, usize)>, nodes: &mut u32) -> Option<(Place, bool)> {
    *nodes += 1;
    if *nodes > 60000 || failed.contains(&(*b, cur, hold, i)) { return None; }
    let mut choices = vec![(cur, hold, i, false)];
    if let Some(h) = hold { if h != cur { choices.push((h, Some(cur), i, true)); } }
    else if i < next.len() { choices.push((next[i], Some(cur), i + 1, true)); }
    for (p, hold2, i2, used) in choices {
        for m in places(b, p) {
            if m.cells.iter().any(|q| q.1 < 24 - rows) { continue; }
            let (nb, n) = lock(b, &m.cells);
            if rows == n { return Some((m, used)); }
            // 空きマスが4の倍数でない区画ができたら打ち切る
            if !fillable(&nb, rows - n) { continue; }
            if i2 < next.len() && pc_dfs(&nb, next[i2], hold2, i2 + 1, rows - n, next, failed, nodes).is_some() {
                return Some((m, used));
            }
        }
    }
    failed.insert((*b, cur, hold, i));
    None
}
fn fillable(b: &Board, rows: i32) -> bool {
    let mut seen = *b;
    for y in (24 - rows) as usize..24 {
        for x in 0..10usize {
            if seen[y] >> x & 1 == 1 { continue; }
            let mut n = 0;
            let mut stack = vec![(x, y)];
            seen[y] |= 1 << x;
            while let Some((i, j)) = stack.pop() {
                n += 1;
                let around = [(i + 1, j), (i.wrapping_sub(1), j), (i, j + 1), (i, j - 1)];
                for (a, c) in around {
                    if a < 10 && c < 24 && c >= (24 - rows) as usize && seen[c] >> a & 1 == 0 {
                        seen[c] |= 1 << a;
                        stack.push((a, c));
                    }
                }
            }
            if n % 4 != 0 { return false; }
        }
    }
    true
}
#[no_mangle]
pub extern "C" fn pc() {
    let io = unsafe { &mut *addr_of_mut!(IO) };
    io[50] = 0;
    let mut b = [0u32; 24];
    for y in 0..24 { b[y] = io[y] as u32; }
    let piece = |v: i32| if (0..7).contains(&v) { Some(v as usize) } else { None };
    let next: Vec<usize> = (0..io[26].clamp(0, 5) as usize).filter_map(|k| piece(io[27 + k])).collect();
    let Some(cur) = piece(io[24]) else { return };
    let hold = piece(io[25]);
    let top = 24 - b.iter().position(|&r| r != 0).unwrap_or(24) as i32;
    let filled_cells: i32 = b.iter().map(|r| r.count_ones() as i32).sum();
    if !(1..=4).contains(&top) { return; }
    for rows in top..=4 {
        let left = rows * 10 - filled_cells;
        let max = (next.len() + 1 + hold.is_some() as usize).min(7) as i32;
        if left % 4 != 0 || left < 4 || left / 4 > max { continue; }
        let mut failed = std::collections::HashSet::new();
        let mut nodes = 0;
        if let Some((m, used)) = pc_dfs(&b, cur, hold, 0, rows, &next, &mut failed, &mut nodes) {
            io[50] = 1; io[51] = used as i32; io[52] = m.tspin as i32;
            for k in 0..4 { io[53 + k * 2] = m.cells[k].0; io[54 + k * 2] = m.cells[k].1; }
            return;
        }
    }
}
fn tst(b: &Board) -> bool {
    b.iter().filter(|r| r.count_ones() >= 8).count() >= 3
        && places(b, T).iter().any(|m| m.tspin && lock(b, &m.cells).1 == 3)
}
/// テトリス用の縦穴 (穴のビット, そろっている段数)。上から最初の並びを見る
fn well_info(b: &Board) -> (u32, i32) {
    let (mut col, mut n) = (0u32, 0i32);
    for y in 0..24 {
        let e = FULL ^ b[y];
        let ready = e != 0 && e & (e - 1) == 0;
        if n == 0 {
            if ready { col = e; n = 1; }
        } else if ready && e == col {
            n += 1;
        } else {
            break;
        }
    }
    (col, n)
}
fn well(b: &Board) -> f32 {
    well_info(b).1.min(4) as f32 * 2.0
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
/// STMBケイブ: 幅3で左右の高さが同じ、深さ2以上の平らな穴
fn stmb(b: &Board) -> bool {
    if holes(b).0 > 0.0 { return false; }
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    (1..=6).any(|x| h[x - 1] == h[x + 3] && h[x] == h[x + 1] && h[x] == h[x + 2] && h[x - 1] >= h[x] + 2)
}
/// LT積み・ST積み・LST積みの土台: 片側7列が平らで、残り3列より高い
fn side_stack(b: &Board) -> bool {
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    [(3usize, 0usize), (0, 7)].iter().any(|&(wide, narrow)| {
        let flat = &h[wide..wide + 7];
        let lo = *flat.iter().min().unwrap();
        let hi = *flat.iter().max().unwrap();
        let side = *h[narrow..narrow + 3].iter().max().unwrap();
        lo >= 2 && hi - lo <= 1 && side <= hi + 2 && h[narrow..narrow + 3].iter().min().unwrap() < &lo
    })
}
/// 穴を作らずに置ける場所がないミノの種類の数
fn stuck_pieces(b: &Board) -> u32 {
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    let mut stuck = 0;
    for p in 0..7 {
        let fits = (0..4).any(|r| {
            let s = shape_of(p, r);
            (-2..10i32).any(|x| {
                let mut low = [-1i32; 4];
                for &(cx, cy) in &s { low[cx as usize] = low[cx as usize].max(cy); }
                let mut level = None;
                (0..4).all(|cx| {
                    if low[cx] < 0 { return true; }
                    let col = x + cx as i32;
                    if !(0..10).contains(&col) { return false; }
                    let v = h[col as usize] + low[cx];
                    *level.get_or_insert(v) == v
                })
            })
        });
        if !fits { stuck += 1; }
    }
    stuck
}
/// 余裕があるときの積み込み: 高さを許し、テトリスの準備と左右のそろいを評価する
fn stack_bonus(b: &Board, w: &[f32; 48]) -> f32 {
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    if *h.iter().max().unwrap() > 14 || holes(b).0 > 1.0 { return 0.0; }
    let (col, ready) = well_info(b);
    let mut score = 0.0f32; let _ = w;
    if ready > 0 {
        let well = col.trailing_zeros() as usize;
        score += ready.min(4) as f32 * 1.5;
        let avg = |s: &[i32]| if s.is_empty() { None } else { Some(s.iter().sum::<i32>() as f32 / s.len() as f32) };
        if let (Some(l), Some(r)) = (avg(&h[..well]), avg(&h[well + 1..])) { score -= (l - r).abs() * 0.8; }
    } else {
        let left: i32 = h[..5].iter().sum();
        let right: i32 = h[5..].iter().sum();
        score -= (left - right).abs() as f32 / 5.0 * 0.8;
    }
    score
}
/// 覚えた地形(横4列×上から4段)がいくつ含まれるか。ai.js の patternKey と同じ計算
fn learned(b: &Board, pats: &std::collections::HashSet<i32>) -> u32 {
    if pats.is_empty() { return 0; }
    let mut count = 0;
    for x in 0..7usize {
        let Some(top) = (0..24).find(|&y| b[y] >> x & 15 != 0) else { continue };
        let mut bits = 0u32;
        for r in 0..4 {
            let row = if top + r < 24 { b[top + r] >> x & 15 } else { 15 };
            bits |= row << (4 * r);
        }
        if pats.contains(&((x as u32 * 65536 + bits) as i32)) { count += 1; }
    }
    count
}
/// テトリス用の1列以外にある、深さ3以上の細い穴 (Iミノ頼みになる)
fn extra_wells(b: &Board) -> u32 {
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    let deep = (0..10).filter(|&x| {
        let left = if x == 0 { 99 } else { h[x - 1] };
        let right = if x == 9 { 99 } else { h[x + 1] };
        left.min(right) - h[x] >= 3
    }).count() as u32;
    deep.saturating_sub(1)
}
/// 2ライン以上のT-Spinが回し入れで撃てる形か (蹴りを使う形も含む)
fn spin_ready(b: &Board) -> bool {
    b.iter().filter(|r| r.count_ones() >= 7).count() >= 2
        && places(b, T).iter().any(|m| m.tspin && lock(b, &m.cells).1 >= 2)
}
/// 打った手そのものの評価 (w[34]〜w[39])
fn move_features(before: &Board, nb: &Board, m: &Place, p: usize, lines: i32, atk: i32, ren: i32) -> [f32; 6] {
    let pc = lines > 0 && nb.iter().all(|&r| r == 0);
    // 真上からまっすぐ落とせない置き方はソフトドロップが必要
    let soft = m.cells.iter().any(|&(x, y)| (0..y).any(|yy| before[yy as usize] >> x & 1 == 1));
    let skim = lines == 1 && !m.tspin && !m.mini;
    let efficiency = if lines > 0 { (atk - lines) as f32 } else { 0.0 };
    let waste_i = p == 0 && lines < 4 && well_info(before).1 >= 4;
    [pc as i32 as f32, soft as i32 as f32, skim as i32 as f32, efficiency, ren.max(0) as f32, waste_i as i32 as f32]
}
/// 盤面の形の評価 (w[24]〜w[33])
fn board_features(b: &Board, hold: Option<usize>) -> [f32; 10] {
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    let (col, ready) = well_info(b);
    let edge = if ready > 0 { (col.trailing_zeros() as f32 - 4.5).abs() } else { 0.0 };
    let mut column_changes = 0;
    for y in 1..24 { column_changes += (b[y] ^ b[y - 1]).count_ones(); }
    let mut parity = 0i32;
    for y in 0..24usize {
        for x in 0..10usize {
            if b[y] >> x & 1 == 1 { parity += if (x + y) % 2 == 0 { 1 } else { -1 }; }
        }
    }
    let flat = (0..9).filter(|&x| h[x] == h[x + 1]).count();
    let middle = h[3..7].iter().map(|&v| (v - 10).max(0)).sum::<i32>();
    // S・Zをすき間なく置ける場所があるか
    let s_ok = (0..8).any(|x| h[x + 1] == h[x] && h[x + 2] == h[x] + 1) || (0..9).any(|x| h[x + 1] == h[x] - 1);
    let z_ok = (0..8).any(|x| h[x] == h[x + 1] + 1 && h[x + 2] == h[x + 1]) || (0..9).any(|x| h[x + 1] == h[x] + 1);
    let mut above = 0u32;
    let mut hole_rows = 0;
    for y in 0..24 {
        if above & !b[y] & FULL != 0 { hole_rows += 1; }
        above |= b[y];
    }
    [(ready > 0) as i32 as f32, ready.min(4) as f32, edge, column_changes as f32, parity.abs() as f32,
     flat as f32, middle as f32, (!s_ok as i32 + !z_ok as i32) as f32, (hold == Some(0)) as i32 as f32, hole_rows as f32]
}
/// REN用: 右4列を空けて左6列を積む
fn ren_score(b: &Board, lines: i32, ren: i32, fire: bool) -> f32 {
    let ready = b.iter().filter(|&&r| r & 903 == 903).count() as f32;
    let res: u32 = b.iter().map(|r| (r & 120).count_ones()).sum();
    let off = (res as f32 - 3.0).abs();
    let mut h = [0i32; 10];
    for x in 0..10 { if let Some(y) = (0..24).find(|&y| b[y] >> x & 1 == 1) { h[x] = 24 - y as i32; } }
    let bump = (h[0] - h[1]).abs() + (h[1] - h[2]).abs() + (h[7] - h[8]).abs() + (h[8] - h[9]).abs();
    let balance = (h[0] + h[1] + h[2] - h[7] - h[8] - h[9]).abs();
    if fire { return (ren + 1) as f32 * 30.0 + ready * 4.0 - off * 6.0; }
    let floating: u32 = b[..22].iter().map(|r| (r & 120).count_ones()).sum();
    let low = (b[23] >> 3) & 15; // 中央4マスの一番下
    let split = low != 0 && { let t = low >> low.trailing_zeros(); t & (t + 1) != 0 };
    let shape = if split { 15.0 } else { 0.0 } + bump as f32 * 1.5 + balance as f32 * 0.7 + floating as f32 * 10.0;
    let mut left = [0u32; 24];
    for y in 0..24 { left[y] = b[y] & 903 | 120; }
    let cells: u32 = b.iter().map(|r| (r & 903).count_ones()).sum();
    ready * 5.0 + cells as f32 * 1.5 - holes(&left).0 * 30.0 - off * 8.0 - shape - if lines > 0 { 25.0 } else { 0.0 }
}

struct Ctx { garbage: usize, hole: Option<usize>, kill: bool, style: i32, pats: std::collections::HashSet<i32>, room: bool, hint: Option<Cells>, dig: bool, bag: i32, push: f32, wait: bool, ren: i32, w: [f32; 48] }
#[derive(Clone, Copy)]
struct Node { score: f32, rew: f32, b: Board, cur: Option<usize>, hold: Option<usize>, i: usize, b2b: bool, ren: i32, chain: i32, sent: i32, first: Option<(Place, bool)>, second: Option<Cells> }

fn expand(n: &Node, next: &[usize], c: &Ctx, out: &mut Vec<Node>) {
    let w = &c.w;
    let Some(cur) = n.cur else { return };
    let mut choices = vec![(cur, n.hold, n.i, false)];
    if let Some(h) = n.hold { choices.push((h, Some(cur), n.i, true)); }
    else if n.i < next.len() { choices.push((next[n.i], Some(cur), n.i + 1, true)); }
    let base_holes = holes(&tslot(&n.b).1).0;
    // ピンチ: 9段以上、または穴が2個以上
    let pinch = base_holes >= 2.0 || n.b.iter().filter(|&&r| r != 0).count() >= 9; // T-Spin用の屋根は穴に数えない
    for (p, hold, i, used) in choices {
        for m in places(&n.b, p) {
            if m.cells.iter().all(|q| q.1 < 4) { continue; }
            let (nb, l) = lock(&n.b, &m.cells);
            let (a, b2b, ren) = attack(l, m.tspin, m.mini, n.b2b, n.ren, &nb);
            let af = a as f32;
            let mut rew = n.rew + w[6] * af + if l > 0 && a == 0 && !c.dig { w[7] } else { 0.0 };
            if c.ren == 0 {
                rew += w[6] * af * 0.8 + if l == 4 { 4.0 * w[13] } else { 0.0 };
                let low = nb.iter().filter(|&&r| r != 0).count() < 13;
                let safe = nb.iter().filter(|&&r| r != 0).count() < 9;
                if l >= 1 && l <= 3 && !m.tspin && !m.mini && low && (!c.dig || safe) && c.style != 3 { rew -= 20.0 * w[14].max(1.0) * if pinch { 0.1 } else { 1.0 }; }
                // 空けている縦穴を、消さずに塞ぐ置き方は地形が悪くなる
                let (col, ready) = well_info(&n.b);
                // ドネイト: Tがすぐ来て(ホールドか次の2個)TSDが撃てるなら、縦穴を塞いでもよい
                let soon = hold == Some(T) || next.iter().skip(i).take(4).any(|&q| q == T);
                let (made, after_spin) = tslot(&nb);
                let donate = soon && l == 0 && made >= 11.0 && holes(&after_spin).0 <= holes(&n.b).0 && tslot(&n.b).0 < 11.0 && well(&after_spin) >= 2.0;
                if donate { rew += 6.0 * w[15]; } // 撃った後にテトリスの準備が戻る形だけ
                if l == 0 && !donate && ready >= 2 && m.cells.iter().any(|q| col >> q.0 & 1 == 1) { rew -= 9.0 * w[15]; }
                // 消したあとに下穴が増える(埋まる)手は避ける
                if l > 0 && holes(&nb).0 > holes(&n.b).0 { rew -= 6.0; }
                // 掘りREN: お邪魔があるときは、消しをつなげるほど高く評価する
                if c.dig && l > 0 { rew += (ren + 1) as f32 * 4.0 + af * 2.5; } // 掘りながら火力も出す
                if p == T {
                    if m.tspin && l > 0 { rew += 6.0 * w[17].max(1.0) * l as f32 - holes(&nb).0 * 1.5 + well(&nb) * 1.5; }
                    else if m.mini && l > 0 && n.b2b { rew += 8.0; } else { rew += w[9] - 4.0; }
                }
            }
            if c.ren == 0 && !c.dig && l > 0 { rew -= (holes(&nb).0 - holes(&n.b).0).max(0.0) * 5.0; }
            if c.ren == 0 && !c.dig && m.tspin && l == 1 { rew -= if c.room { 18.0 } else { 4.0 }; }
            if c.ren == 0 && c.style != 3 && l > 0 && n.b2b && !b2b && nb.iter().filter(|&&r| r != 0).count() < 16 { rew -= w[18].max(1.0) * if pinch { 8.0 } else if c.dig { 20.0 } else { 48.0 }; }
            if c.ren == 0 && !c.dig && l >= 1 && l <= 3 && !m.tspin && nb.iter().any(|&r| r != 0)
                && n.b.iter().filter(|&&r| r != 0).count() < 13 {
                let better = well(&nb) > well(&n.b) || (tslot(&nb).0 >= 11.0 && tslot(&n.b).0 < 11.0);
                if !better && !pinch && c.style != 3 && !m.mini { rew -= 8.0; }
            }
            // 穴を増やす置き方は、ほかの何より重く減点する
            let (tv, after_t) = tslot(&nb);
            rew -= (holes(&after_t).0 - base_holes).max(0.0) * 9.0 * w[16].max(1.0);
            // きれいなドネイト: 撃ったあともテトリスの準備が残るT-Spinの形
            if c.ren == 0 && tv >= 11.0 && well(&after_t) >= 4.0 { rew += 2.0; }
            if c.style == 2 && !c.dig {
                if m.tspin && l >= 2 { rew += 8.0; }
                if l == 4 { rew += 6.0; }
                if l >= 1 && l <= 3 && !m.tspin { rew -= 6.0; }
            }
            if c.ren == 0 {
                for (k, v) in move_features(&n.b, &nb, &m, p, l, a, ren).iter().enumerate() { rew += w[34 + k] * v; }
            }
            if c.ren == 0 {
                // お邪魔を巻き込んだテトリス・T-Spin
                if n.first.is_none() && c.garbage > 0 && (l == 4 || (m.tspin && l >= 2)) {
                    let dug = (24 - c.garbage..24).any(|y| {
                        let add = m.cells.iter().filter(|q| q.1 as usize == y).fold(0u32, |v, q| v | (1 << q.0));
                        n.b[y] | add == FULL
                    });
                    if dug { rew += w[43]; }
                }
                if c.kill { rew += af * w[44]; } // 相手が窒息間近なら押し切る
                // テトリスできるのに小さく消さない
                let tall = n.b.iter().filter(|&&r| r != 0).count() >= 17;
                if !tall && !pinch && (p == 0 || n.hold == Some(0)) && l >= 1 && l <= 3 && !m.tspin && !m.mini && well_info(&n.b).1 >= 4 { rew -= w[46].max(10.0); }
                // Tの温存: T-Spinの形があるのに平積みに使わない
                if p == T && !(m.tspin && l > 0) && !(m.mini && l > 0) && tslot(&n.b).0 >= 4.0 { rew -= 6.0; }
                if l == 4 { rew += w[46].max(10.0) * 0.3; }
                // できているT-Spinの穴を埋めない
                if p != T && l == 0 && tslot(&n.b).0 >= 11.0 && tslot(&nb).0 < 11.0 { rew -= w[47]; }
            }
            let chain = if l == 0 { n.chain } else if b2b { n.chain + 1 } else { 0 };
            if c.ren == 0 && l > 0 && b2b && n.b2b { rew += 5.0 * (1.0 + chain as f32).ln(); }
            // 連鎖の発動中は、消せる手があるかぎり消し続ける
            if c.ren == 2 { rew += if l > 0 { 100.0 - (l - 1) as f32 * 45.0 } else { -300.0 }; } // 1段ずつ消して長くつなぐ
            if n.first.is_none() {
                if c.wait && !pinch && c.ren == 0 && l > 0 { rew -= 25.0; } // 相殺外し: 今は消さない
                if c.hint == Some(m.cells) { rew += 2.0; }
                rew += af * c.push;
            }
            let score = if c.ren > 0 {
                rew + ren_score(&nb, l, ren, c.ren == 2)
            } else {
                // 中盤の形: 撃った後の地形で評価し、STSDやDTも加点
                let (mut v, after) = tslot(&nb);
                let dirty = holes(&after).0;
                if dirty > 0.0 { v *= 0.4; } // 穴がある地形で無理にT-Spinを作らない
                if holes(&after).0 > holes(&n.b).0 { v *= 0.3; } // 撃った後が汚くなる形は低く見る
                let mut s = rew + shape_score(&after, w) + v * w[21] + well(&nb);
                if v >= 11.0 {
                    let second = tslot(&after).0;
                    s += second * 0.8;
                    // LST積み: 3列目(か8列目)が空く形でT-Spinが続くとき
                    let lst = [2, 7].iter().any(|&x| (0..24).any(|y| nb[y] != 0 && nb[y] >> x & 1 == 0 && nb[y].count_ones() >= 8));
                    if lst && second > 4.0 { s += 3.0; }
                    if tst(&after) { s += if c.room { 18.0 } else { 10.0 }; } // 余裕があればDT砲を優先
                }
                if n.first.is_none() && l == 0 && hold != Some(T) && tst(&nb) {
                    // TST: 撃った後に穴が残らない形だけを狙う
                    if let Some(shot) = places(&nb, T).into_iter().find(|p| p.tspin && lock(&nb, &p.cells).1 == 3) {
                        let rest = lock(&nb, &shot.cells).0;
                        if holes(&rest).0 == 0.0 {
                            s += if c.room { 16.0 } else { 8.0 };
                            if tst(&rest) { s += if c.room { 18.0 } else { 6.0 }; } // TSTタワー
                        }
                    }
                }
                s += w[10] * nb.iter().filter(|r| r.count_ones() >= 8).count() as f32;
                s += w[12] * dig_cost(&nb) as f32;
                s -= dirty * 3.0;
                s -= stuck_pieces(&after) as f32 * 4.0 * w[19];
                s -= extra_wells(&after) as f32 * 4.0 * w[20];
                if c.style == 3 { s -= (after.iter().filter(|&&r| r != 0).count() as f32 - 4.0).max(0.0) * 5.0; } // パフェ型は低く保つ
                // REN型は中央を空けておき、中開けを始められるようにする
                if c.style == 1 { s -= after.iter().map(|r| (r & 120).count_ones()).sum::<u32>() as f32 * 1.2; }
                s += learned(&nb, &c.pats).min(2) as f32 * 2.0 * w[22];
                for (k, v) in board_features(&after, hold).iter().enumerate() { s += w[24 + k] * v; }
                // Fin・NEO・ISOなど、回し入れが必要な形を実際にTを動かして調べる
                if n.first.is_none() && l == 0 && v < 11.0 && hold != Some(T) && spin_ready(&nb) { s += 8.0 * w[23]; }
                if c.room && c.style != 3 { s += stack_bonus(&after, w); }
                // 掘り: 穴の上の積み、埋まった穴、残りのお邪魔段が少ないほど良い
                if c.dig {
                    let rows = nb.iter().filter(|r| r.count_ones() == 9).count() as f32;
                    s -= dig_cost(&nb) as f32 * 1.2 + holes(&nb).0 * 2.0 + rows * 2.0;
                }
                if stmb(&nb) { s += 4.0; }
                // 片側を平らに積んで、反対側でTSDを繰り返す形 (LT・ST・LST)
                if v >= 7.0 && side_stack(&after) { s += 5.0; }
                s + if b2b { w[8] } else { 0.0 } + if hold == Some(T) { 3.0 } else { 0.0 }
            };
            // 追加の報酬 (w[40]〜w[45])
            let sent = n.sent + a;
            let score = if c.ren > 0 { score } else {
                let mut x = 0.0f32;
                // きれいな地形で、すぐ撃てる構えを高く評価する
                let (tv, clean) = tslot(&nb);
                if holes(&clean).0 == 0.0 {
                    x += 4.0;
                    if well_info(&nb).1 >= 4 { x += 6.0; }
                    if tv >= 11.0 { x += 6.0; }
                    if hold == Some(T) || hold == Some(0) { x += 3.0; }
                }
                if sent >= 4 { x += w[40] * (sent * sent).min(400) as f32; } // スパイク
                if let Some(hc) = c.hole { // お邪魔の穴まで直通
                    let top = (0..24usize).find(|&y| nb[y] >> hc & 1 == 1).unwrap_or(24);
                    if top + c.garbage >= 24 { x += w[41]; }
                }
                let (col, ready) = well_info(&nb);
                if (hold == Some(0) && ready >= 4) || (hold == Some(T) && tslot(&nb).0 >= 11.0) { x += w[42]; } // 攻撃待機
                let wx = col.trailing_zeros() as usize;
                if ready > 0 && wx >= 2 && wx <= 7 { // 中を開けるときは両側の高さをそろえる
                    let mut h = [0i32; 10];
                    for k in 0..10 { if let Some(y) = (0..24usize).find(|&y| nb[y] >> k & 1 == 1) { h[k] = 24 - y as i32; } }
                    let left = h[..wx].iter().sum::<i32>() as f32 / wx as f32;
                    let right = h[wx + 1..].iter().sum::<i32>() as f32 / (9 - wx) as f32;
                    x -= (left - right).abs() * w[45];
                }
                score + x
            };
            out.push(Node { score, rew, b: nb, chain, sent, cur: next.get(i).copied(), hold, i: i + 1, b2b, ren,
                first: n.first.or(Some((m, used))), second: if n.first.is_some() { n.second.or(Some(m.cells)) } else { None } });
        }
    }
}

fn think(start: Node, next: &[usize], depth: usize, width: usize, c: &Ctx) -> Option<((Place, bool), Option<Cells>)> {
    let mut follow = None;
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
        follow = out[0].second;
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
            if count > 0 && sum / count as f32 > top { top = sum / count as f32; best = n.first; follow = n.second; }
        }
    }
    best.map(|m| (m, follow))
}

// JSとのやり取り用の領域
static mut IO: [i32; 192] = [0; 192];
#[no_mangle]
pub extern "C" fn io_ptr() -> *mut i32 { addr_of_mut!(IO) as *mut i32 }

#[no_mangle]
pub extern "C" fn search() {
    let io = unsafe { &mut *addr_of_mut!(IO) };
    let mut b = [0u32; 24];
    for y in 0..24 { b[y] = io[y] as u32; }
    let piece = |v: i32| if (0..7).contains(&v) { Some(v as usize) } else { None };
    let next: Vec<usize> = (0..io[26].clamp(0, 5) as usize).filter_map(|k| piece(io[27 + k])).collect();
    let mut w = [0.0f32; 48];
    for k in 0..10 { w[k] = io[39 + k] as f32 / 1000.0; }
    for k in 0..3 { w[10 + k] = io[61 + k] as f32 / 1000.0; }
    for k in 0..11 { w[13 + k] = io[148 + k] as f32 / 1000.0; } // 学習する倍率
    for k in 0..16 { w[24 + k] = io[160 + k] as f32 / 1000.0; }
    for k in 0..8 { w[40 + k] = io[176 + k] as f32 / 1000.0; }
    for k in [7, 11, 24, 29, 32, 33, 36, 39] { w[k] = 0.0; } // ほかの項目と重複
    w[40] = w[40].max(0.45); // まとめ打ち
    w[38] = w[38].max(0.3); // 追加の評価項目
    let dig = io[83] >= 2;
    let mut h: Cells = [(0, 0); 4];
    for k in 0..4 { h[k] = (io[64 + k * 2], io[65 + k * 2]); }
    let hint = if io[72] != 0 { Some(h) } else { None };
    let pats = (0..io[99].clamp(0, 48) as usize).map(|k| io[100 + k]).collect();
    let garbage = io[83].clamp(0, 20) as usize;
    let mut hole = None;
    if garbage > 0 {
        let e = FULL ^ b[24 - garbage];
        if e.count_ones() == 1 { hole = Some(e.trailing_zeros() as usize); }
    }
    let c = Ctx { garbage, hole, kill: io[84] != 0, style: io[98], pats, room: io[82] != 0, hint, dig, bag: io[60], push: io[36] as f32, wait: io[37] != 0, ren: io[38], w };
    let start = Node { score: 0.0, rew: 0.0, b, cur: piece(io[24]), hold: piece(io[25]), i: 0, b2b: io[32] != 0, ren: io[33], chain: io[85].clamp(0, 30), sent: 0, first: None, second: None };
    let found = think(start, &next, io[34].max(1) as usize, io[35].max(1) as usize, &c)
        .or_else(|| think(start, &next, 1, 64, &c))
        .or_else(|| start.cur.and_then(|p| places(&start.b, p).into_iter()
            .max_by_key(|m| m.cells.iter().map(|q| q.1).min().unwrap_or(0))
            .map(|m| ((m, false), None))));
    match found {
        Some(((m, used), follow)) => {
            io[81] = follow.is_some() as i32;
            if let Some(f) = follow { for k in 0..4 { io[73 + k * 2] = f[k].0; io[74 + k * 2] = f[k].1; } }
            io[50] = 1; io[51] = used as i32; io[52] = (m.tspin || m.mini) as i32;
            for k in 0..4 { io[53 + k * 2] = m.cells[k].0; io[54 + k * 2] = m.cells[k].1; }
        }
        None => io[50] = 0,
    }
}
