# Slide3D

スマホ縦画面向けのWebアプリです。上部にthree.jsのプロシージャルCGを表示し、下部の2本の縦スライダーでその形を変えます。中央のボタンでテーマ（巻貝 / 樹木 / クラゲ / 惑星）を切り替えます。設計は [DESIGN.md](DESIGN.md) にあります。

## 開発

```sh
npm install
npm run dev      # 開発サーバー
npm run build    # 型チェック + dist/ へビルド
```

## GitHub Pages への公開

`.github/workflows/deploy.yml` は、`main` への push（または手動実行）でビルドし、GitHub Pages に公開します。

初回だけ、リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にしてください。
