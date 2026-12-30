# 百首（HYAKUSHU）

小倉百人一首100首の上の句と下の句を、決まり字から思い出すための日本語学習アプリです。

## ローカル起動

リポジトリ直下で実行し、ブラウザで `http://localhost:8000/` を開きます。ビルドと依存パッケージの導入は不要です。Windowsでは `py` を使えます。

```bash
python3 -m http.server 8000 --directory docs
```

```bash
node --test tests/*.test.mjs
```

## 練習する

- **爆速クイズ**　10問が初期設定です。範囲、問題数、表示、出題順を選んで開始します。数字の1〜4で回答し、EnterまたはSpaceで先に進めます。セット結果で正答率や回答時間を確認し、誤答・スキップした札だけを練習できます。
- **暗記カード**　下の句を思い出してから答えをめくります。答えを開くと、歌の詳細も確認できます。
- **100首一覧**　決まり字、上下の句、歌人名などで検索できます。札を開くと現代語訳と暗記のヒントを表示します。
- **苦手札**　誤答・スキップした札を確認し、集中練習できます。

## 歌データと出典

`docs/data/poems.json` は初版の歌番号と対応を維持しています。初版は `reference/hyakushu-original.html` に保存しています。

- 100首のかな本文をWikisourceの本文と照合し、表記差を「文化ネット」の読み札・取り札と比較しました。第89首の「よはり」、第92首の「かはく」は歴史的仮名遣いに修正しました。第33・44・70・74首は表記や読みの異同があるため、初版と同じ表記を採用しています。第23首は繰り返し記号を使わず表記しています。[Wikisource「小倉百人一首」](https://ja.wikisource.org/wiki/小倉百人一首) · [文化ネット「歌一覧」](https://www.bunkanet.jp/manabi/hyakunin-isshu-karuta/element/)
- 全首の決まり字を歌番号順に見比べ、字数の内訳（7・42・37・6・2・6首）を確認しました。画面では初版のかな表記を使い、競技での読みと表記が異なる場合は詳細に併記します。いずれも100首が残っている場合の決まり字です。[全日本かるた協会「はじめての競技かるた」](https://www.karuta.or.jp/karuta/first-time/) · [日本台湾交流協会「決まり字一覧表」](https://www.koryu.or.jp/Portals/0/resources/taipei/ez3_contents_nsf/15/39F332E2314D35BE49257F450016EAB2/%24FILE/20153nihongokenshuresume2.pdf#page=2)
- 現代語訳と暗記ヒントは、語の掛かり方や情景を手がかりに、本アプリ向けの短い言い換えとして作成しました。解釈が分かれる歌には練習用の一つの読みを示しています。

## GitHub Pages

公開ファイルは `docs/` にあり、入口は `index.html` です。公開する際は、[対象リポジトリ](https://github.com/Ryu-mei-15/Hyakushu) へ `main` をプッシュし、Settings → Pages の Source を **Deploy from a branch**、配信元を **main /docs** に設定します。公開URLは設定後に Pages 画面で確認できます。[GitHub Pages公式手順](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
