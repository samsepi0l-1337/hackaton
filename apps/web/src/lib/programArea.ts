type RegionalProgram = {
  resource: {
    id: string;
    regions: readonly string[];
    title: string;
    agency: string;
    target: string | null;
    content: string;
    procedure: string | null;
  };
};

export function selectRegionalPrograms<T extends RegionalProgram>(
  items: T[],
  region: string | undefined,
  district: string | undefined,
  districts: readonly string[],
): { shown: T[]; wideIds: Set<string> } {
  const inArea = region
    ? items.filter(({ resource }) => resource.regions.some((name) => name === region || name === '부울경'))
    : items;
  const wideIds = new Set<string>();
  if (!region || !district) return { shown: inArea, wideIds };

  // Consume longer names first, so e.g. 강서구 does not also imply 서구.
  const forms = [...districts].sort((a, b) => b.length - a.length)
    .flatMap((name) => (name.length >= 3 ? [name, name.slice(0, -1)] : [name])
      .map((form) => ({ name, form })));
  const named: T[] = [];
  const wide: T[] = [];
  for (const card of inArea) {
    const { id, title, agency, target, content, procedure } = card.resource;
    let text = [title, agency, target, content, procedure].filter(Boolean).join(' ');
    let hasDistrict = false;
    let matches = false;
    for (const { name, form } of forms) {
      if (!text.includes(form)) continue;
      hasDistrict = true;
      if (name === district) { matches = true; break; }
      text = text.split(form).join(' ');
    }
    if (matches) named.push(card);
    else if (!hasDistrict) { wide.push(card); wideIds.add(id); }
  }
  return { shown: [...named, ...wide], wideIds };
}
