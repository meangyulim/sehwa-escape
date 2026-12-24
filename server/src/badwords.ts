// 닉네임 금칙어 (CONTRACTS 4절). 공백·기호를 뺀 소문자 이름에 부분 문자열로 들어 있으면 거부한다.
// 목록 보강은 여기서만 한다.
export const BADWORDS: readonly string[] = [
  '시발', '씨발', '씨빨', '시빨', 'ㅅㅂ', 'ㅆㅂ', '십새', '씹', '병신', 'ㅂㅅ', '븅신', '좆', 'ㅈ같', '존나', 'ㅈㄴ',
  '개새', '새끼', 'ㅅㄲ', '미친년', '미친놈', '닥쳐', '꺼져', '엠창', '느금', '니애미', '니엄', '애미', '애비',
  '지랄', 'ㅈㄹ', '등신', '똘추', '찐따', '한남', '김치녀', '섹스', '야동', '보지', '자지',
  'fuck', 'shit', 'bitch', 'sex', 'porn', 'dick', 'pussy', 'nigg', 'fag',
];

/** 비교용으로 정규화: 소문자, 공백·숫자·기호 제거(우회 표기 'ㅅ.ㅂ', '시1발' 등). */
function squash(s: string): string {
  return s.toLowerCase().replace(/[\s\d\p{P}\p{S}_]/gu, '');
}

/** 이 게임에서 흔한 말인데 뒷글자와 이어지면 금칙어로 읽히는 것(T5-105: '야자 지킴이'·'야자지옥') → 지우고 본다. '야자자지' 같은 우회는 그대로 걸린다 */
const FINE = ['야자'];

export function hasBadWord(name: string): boolean {
  const s = FINE.reduce((t, w) => t.replaceAll(w, '·'), squash(name));
  return BADWORDS.some((w) => s.includes(w));
}
