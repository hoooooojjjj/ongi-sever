export const VOLUNTEER_REGIONS = [
  "서울",
  "인천",
  "경기도",
  "강원도",
  "대전",
  "충남",
  "전북",
  "전남",
  "광주",
  "대구",
  "경북",
  "울산",
  "부산",
  "경남",
  "제주도",
] as const;

export type VolunteerRegion = (typeof VOLUNTEER_REGIONS)[number];

export const SEARCHABLE_MAILBOX_REGIONS: ReadonlySet<string> = new Set([
  "서울",
  "충남",
  "경기도",
]);

export const MAILBOXES_BY_REGION: Record<VolunteerRegion, readonly string[]> = {
  서울: [
    "삼청동 돌담길",
    "덕수궁 돌담길",
    "혜화 마로니에 공원",
    "서울역",
    "한양대 역사",
    "홍대입구역",
    "SRT 수서역",
    "서울추모공원",
    "우표박물관",
    "서울시공익활동지원센터",
    "신촌 청년푸드스토어",
    "MARU 180",
    "언더스탠드 에비뉴",
    "각당복지재단",
    "키움증권",
    "브릭스 성수",
    "헤이그라운드 서울숲점",
    "헤이그라운드 성수시작점",
    "히즈빈스 서울영동교회점",
    "송정북스",
    "해공도서관",
    "JYP CENTER",
    "서울광역청년센터",
    "은평자립준비청년청",
    "모두의 학교",
    "청춘삘딩",
    "CGV 강변",
    "CGV 성신여대",
    "CGV 연남",
    "CGV 영등포",
    "CGV 왕십리",
    "CGV 용산",
    "중부 소방서",
    "용산 소방서",
    "사직동 한사랑의집",
    "혜화 한사랑의집",
  ],
  인천: [
    "계양구 청년공간",
    "누들플랫폼",
    "영종역사관",
    "중구문화회관",
    "CGV 인천",
    "유유기지 강화",
  ],
  경기도: [
    "김포추모공원",
    "만안구 보건소",
    "서울시립 승화원",
    "서울시립 용미리",
    "자하연 추모공원",
    "광명시 청년동",
    "CGV 광교",
    "CGV 소풍",
    "CGV 신세계 경기",
    "CGV 안산",
    "CGV 위례",
    "CGV 일산",
    "CGV 판교",
  ],
  강원도: ["CGV 춘천"],
  대전: ["서대전네거리역", "CGV 대전"],
  충남: [
    "공주휴게소",
    "영인산산림박물관",
    "충남아동자립지원전담기관",
    "충남도청",
    "청년센터 안서이음",
    "천안행복기숙사",
    "천안 중앙도서관",
    "천안아산역",
    "보령청년커뮤니티센터",
    "논산시청 북카페",
    "단국대",
    "한국기술교육대",
    "호서대",
    "국립공주대",
    "나사렛대",
    "남서울대",
    "연암대",
    "공주교육대",
    "선문대",
    "순천향대",
    "유원대",
    "한국폴리텍대",
    "한서대",
    "금강대",
    "신성대",
    "세한대",
    "청운대",
    "중부대",
    "한국전통문화대",
    "충남도립대",
    "혜전대",
  ],
  전북: ["CGV 전주효자"],
  전남: ["무안복합문화센터", "무안 청년플랫폼", "목포 소방서"],
  광주: ["새로나 추모관", "CGV 광주상무"],
  대구: ["CGV 대구", "대구 남구 청년센터"],
  경북: ["국립산림치유원", "가야산생태탐방원"],
  울산: ["CGV 울산삼산", "울산 교육청"],
  부산: ["CGV 서면"],
  경남: ["낙원추모공원"],
  제주도: ["CGV 제주점"],
};

export function isVolunteerRegion(value: string): value is VolunteerRegion {
  return (VOLUNTEER_REGIONS as readonly string[]).includes(value);
}

export function isSearchableMailboxRegion(region: string): boolean {
  return SEARCHABLE_MAILBOX_REGIONS.has(region);
}

export function mailboxesForRegion(region: string): readonly string[] {
  if (!isVolunteerRegion(region)) return [];
  return MAILBOXES_BY_REGION[region];
}

export function filterMailboxes(region: string, query: string): string[] {
  const list = mailboxesForRegion(region);
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [...list];
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return list.filter((name) => {
    const lower = name.toLowerCase();
    const compact = lower.replace(/\s+/g, "");
    return tokens.every(
      (token) => lower.includes(token) || compact.includes(token),
    );
  });
}

export function formatVolunteerLocation(
  region: string,
  mailbox?: string,
): string {
  const cleanRegion = region.trim();
  const cleanMailbox = (mailbox ?? "").trim();
  if (!cleanRegion) return "";
  return cleanMailbox ? `${cleanRegion}(${cleanMailbox})` : cleanRegion;
}
