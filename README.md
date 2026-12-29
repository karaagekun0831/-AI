# テトリス 対 AI (Rust + WebAssembly)

## 公開のしかた
1. GitHubで新しいリポジトリを作り、このフォルダの中身を全部アップロードする（`.github` フォルダも忘れずに）
2. リポジトリの Settings → Pages → Source を **GitHub Actions** にする
3. Actionsタブの build-and-deploy が緑になったら、表示されたURLを開く

## 中身
- `src/lib.rs` … AIの探索（Rust）
- `web/index.html` … 画面と操作
- `web/ai.js` … テンプレ・パフェ探索・学習
- `web/worker.js` … AIを別スレッドで動かす
