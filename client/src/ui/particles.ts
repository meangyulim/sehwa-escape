// Korean syllable endings, including the last spoken digit or letter of a nickname.
function ending(word: string) {
  const last = word.normalize().match(/[가-힣a-z0-9](?=[^가-힣a-z0-9]*$)/i)?.[0] ?? '';
  if (/[가-힣]/.test(last)) return (last.charCodeAt(0) - 0xac00) % 28;
  if (/[178lr]/i.test(last)) return 8; // rieul
  return /[036mn]/i.test(last) ? 1 : 0;
}

// Substitute once so a nickname containing a placeholder or "$&" stays literal.
export function formatNotice(template: string, fields: Record<string, string>) {
  return template.replace(/\{(name|by|room)\}(\(이\)가|\(을\)를|\(으\)로)?/g, (_, key: string, pair?: string) => {
    const word = fields[key] ?? '';
    if (!pair || !word) return word;
    const final = ending(word);
    if (pair === '(으)로') return word + (final && final !== 8 ? '으로' : '로');
    return word + (final ? pair[1] : pair[3]);
  });
}
