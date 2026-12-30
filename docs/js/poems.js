let poems = [];
try {
  const response = await fetch(new URL('../data/poems.json', import.meta.url));
  if (!response.ok) throw new Error('Poem data could not be loaded');
  poems = await response.json();
} catch {
  document.getElementById('main').textContent = '歌データを読み込めませんでした。ページを再読み込みしてください。';
}
export { poems };
