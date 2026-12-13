// Korean syllable endings, including the last spoken digit or letter of a nickname.
function ending(word: string) {
  const last = word.normalize().match(/[가-힣a-z0-9](?=[^가-힣a-z0-9]*$)/i)?.[0] ?? '';
  if (/[가-힣]/.test(last)) return (last.charCodeAt(0) - 0xac00) % 28;
  if (/[178lr]/i.test(last)) return 8; // rieul
  return /[036mn]/i.test(last) ? 1 : 0;
}

// Keep nicknames separate from handwritten particles, including literal "$&" or braces.
export function noticeParts(template: string, fields: Record<string, string>) {
  const parts: (string | { nickname: string })[] = [];
  let start = 0;
  for (const match of template.matchAll(/\{(name|by|room)\}(\(이\)가|\(을\)를|\(으\)로)?/g)) {
    const key = match[1]!, pair = match[2];
    const word = fields[key] ?? '';
    parts.push(template.slice(start, match.index), key === 'room' ? word : { nickname: word });
    start = match.index + match[0].length;
    if (!pair || !word) continue;
    const final = ending(word);
    parts.push(pair === '(으)로' ? (final && final !== 8 ? '으로' : '로') : (final ? pair[1]! : pair[3]!));
  }
  parts.push(template.slice(start));
  return parts;
}

export function formatNotice(template: string, fields: Record<string, string>) {
  return noticeParts(template, fields).map(part => typeof part === 'string' ? part : part.nickname).join('');
}
