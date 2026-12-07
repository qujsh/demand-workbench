import type { NoteLocation } from './api/amapSdk';

// 与后端 NoteState.PublicPlace 的公开粒度一致。
const locality = /^[\p{Script=Han}]{1,20}$/u;
const detailedAddress =
  /(?:路|街|弄|巷|道)[\d一二三四五六七八九十百]+(?:号|弄)|[\d一二三四五六七八九十百]+(?:号楼|栋|幢|单元|室)|[\r\n]/u;

export function shortNotePlaceName(name: string, address: string): string {
  const label = name.trim();
  return label.length <= 120 && label !== address.trim() && !detailedAddress.test(label)
    ? label
    : '';
}

export function publicNotePlaceName(location: NoteLocation | null): string {
  if (!location || !locality.test(location.city.trim())) return '';
  return shortNotePlaceName(
    location.placeName ?? (location.poiId.trim() ? location.name : ''),
    location.address,
  );
}

/** 识别高德格式化地址里紧跟在门牌号后的地点名称。 */
export function inferNotePlaceName(address: string): string | undefined {
  const tail = address
    .match(
      /(?:路|街|道|巷|弄)[0-9０-９一二三四五六七八九十百]+(?:[-－][0-9０-９]+)?号([^\r\n]+)$/u,
    )?.[1]
    ?.trim();
  if (
    !tail ||
    !/^[\p{L}]/u.test(tail) ||
    /^(?:院(?:$|[0-9０-９])|附|附近|对面|旁|东侧|西侧|南侧|北侧|楼|室|单元|楼栋|栋|幢|之一)/u.test(
      tail,
    ) ||
    /(?:[0-9０-９一二三四五六七八九十百]+(?:楼|号|栋|幢|单元|室)|附近|对面|旁边|交叉口)/u.test(tail)
  )
    return undefined;
  return shortNotePlaceName(tail, address) || undefined;
}

export function withInferredNotePlaceName(location: NoteLocation): NoteLocation {
  if (publicNotePlaceName(location)) return location;
  const placeName = inferNotePlaceName(location.address);
  return placeName ? { ...location, placeName } : location;
}
