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

export function publicNoteLocationLabel(location: NoteLocation | null): string {
  const city = location?.city.trim() ?? '';
  if (!location || !locality.test(city)) return '';
  const cityLabel = city.replace(/^(.+)市$/u, '$1');
  const place = location.showPlaceName ? publicNotePlaceName(location) : '';
  if (place) return place === city || place === cityLabel ? cityLabel : `${cityLabel} · ${place}`;
  if (!location.showDistrict && !location.showPlaceName) return cityLabel;

  const districtPattern = /^([\p{Script=Han}]{1,12}?(?:自治区|自治县|新区|区|县|旗|市))/u;
  const address = location.address.trim();
  const offset = address.indexOf(city);
  let district = location.district?.trim();
  if (!district && offset >= 0) {
    const rest = address.slice(offset + city.length).trimStart();
    const districtAddress = city.endsWith('市') ? rest : rest.replace(/^市/u, '').trimStart();
    district = districtAddress.match(districtPattern)?.[1];
  }
  if (
    !district ||
    district === city ||
    district.match(districtPattern)?.[1] !== district ||
    /小区|社区|园区|校区|街区|片区|市区|街道|号/u.test(district)
  ) {
    return cityLabel;
  }
  return `${district} · ${cityLabel}`;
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
