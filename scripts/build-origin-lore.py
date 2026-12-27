"""Collect the story text behind each class, subclass, species and background for the builder's reader.

Usage: python3 scripts/build-origin-lore.py ../5etools-v2.41.2
"""
import argparse, copy, importlib.util, json, re
from pathlib import Path

spec = importlib.util.spec_from_file_location('character_index', Path(__file__).with_name('build-character-rules.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

ROOT = Path(__file__).resolve().parents[1]


def listed(value):
    return value if isinstance(value, list) else [value]


def replace_text(node, pattern, replacement, flags):
    if isinstance(node, str):
        return re.sub(pattern, replacement, node, flags=re.I if 'i' in flags else 0)
    if isinstance(node, list):
        return [replace_text(item, pattern, replacement, flags) for item in node]
    if isinstance(node, dict):
        return {key: replace_text(value, pattern, replacement, flags) for key, value in node.items()}
    return node


def change(entries, op):
    """One of 5etools' edits to a copied record's text."""
    if not isinstance(op, dict):
        return entries
    mode = op.get('mode')
    items = copy.deepcopy(listed(op.get('items', [])))
    if mode == 'appendArr':
        return entries + items
    if mode == 'prependArr':
        return items + entries
    if mode == 'replaceTxt':
        return replace_text(entries, op['replace'], op.get('with', ''), op.get('flags', ''))

    def position(target):
        if isinstance(target, dict):
            return target.get('index')
        return next((i for i, entry in enumerate(entries)
                     if isinstance(entry, dict) and entry.get('name') == target), None)

    if mode == 'replaceArr':
        index = position(op['replace'])
        return entries if index is None else entries[:index] + items + entries[index + 1:]
    if mode == 'insertArr':
        return entries[:op['index']] + items + entries[op['index']:]
    if mode == 'removeArr':
        gone = {position(name) for name in listed(op.get('names', op.get('items', [])))}
        return [entry for i, entry in enumerate(entries) if i not in gone]
    return entries


def resolved_entries(records, record, chain=()):
    """A record's text, following the record it was copied from and the edits made to it."""
    link = record.get('_copy')
    if 'entries' in record:
        return record['entries']
    if not link:
        return []
    identity = (link['name'], link['source'])
    parent = records.get(identity)
    if not parent or identity in chain:
        return []
    entries = copy.deepcopy(resolved_entries(records, parent, (*chain, identity)))
    for key, ops in (link.get('_mod') or {}).items():
        if key in {'entries', '*', '_'}:
            for op in listed(ops):
                entries = change(entries, op)
    return entries


def prose(node):
    """Drop pictures, which the reader does not show."""
    if isinstance(node, list):
        return [kept for kept in (prose(item) for item in node) if kept not in (None, {}, [])]
    if isinstance(node, dict):
        if node.get('type') in {'image', 'gallery'}:
            return None
        cleaned = {key: prose(value) for key, value in node.items() if key not in {'images', 'page'}}
        if 'entries' in node and not cleaned.get('entries'):
            return None
        return cleaned
    return node


def by_identity(records):
    return {(x['name'], x['source']): x for x in records if 'name' in x}


def build(source, builder):
    read = source.read
    result = {'class': {}, 'subclass': {}, 'species': {}, 'background': {}, 'rules': {'species': {}, 'background': {}}}

    for filename in read('class/index.json').values():
        try:
            fluff = read('class/fluff-' + filename)
        except (FileNotFoundError, KeyError):
            continue
        classes = by_identity(fluff.get('classFluff', []))
        for identity, record in classes.items():
            text = prose(resolved_entries(classes, record))
            if text:
                result['class']['|'.join(identity).lower()] = text
        subclasses = by_identity(fluff.get('subclassFluff', []))
        for record in fluff.get('subclassFluff', []):
            text = prose(resolved_entries(subclasses, record))
            if text:
                key = '|'.join([record.get('className', ''), record.get('shortName', record['name']), record['source']])
                result['subclass'][key.lower()] = text

    species_fluff = by_identity(read('fluff-races.json').get('raceFluff', []))
    background_fluff = by_identity(read('fluff-backgrounds.json').get('backgroundFluff', []))
    lower = {(name.lower(), src.lower()): record for (name, src), record in species_fluff.items()}

    def add(kind, key, records, record):
        text = prose(resolved_entries(records, record)) if record else []
        if text:
            result[kind][key.lower()] = text

    for species in builder['species']:
        key = species['name'] + '|' + species['source']
        add('species', key, species_fluff, species_fluff.get((species['name'], species['source'])))
        for sub in species.get('subraces', []):
            short = sub['name'].removesuffix(' ' + species['name'])
            for name in (f"{species['name']} ({sub['name']})", f"{species['name']} ({short})", sub['name']):
                record = lower.get((name.lower(), sub.get('source', species['source']).lower()))
                if record:
                    add('species', key + '|' + sub['id'], species_fluff, record)
                    break
    for background in builder['backgrounds']:
        key = background['name'] + '|' + background['source']
        add('background', key, background_fluff, background_fluff.get((background['name'], background['source'])))

    # Some records are "the same as that one, but": the builder's data leaves their rules out.
    for kind, filename, field, chosen in (('species', 'races.json', 'race', builder['species']),
                                          ('background', 'backgrounds.json', 'background', builder['backgrounds'])):
        records = by_identity(read(filename)[field])
        for item in chosen:
            record = records.get((item['name'], item['source']))
            if record and not item.get('entries'):
                add_rules = prose(resolved_entries(records, record))
                if add_rules:
                    result['rules'][kind][(item['name'] + '|' + item['source']).lower()] = add_rules
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--builder', type=Path, default=ROOT / 'dist' / 'character-builder-data.json')
    parser.add_argument('--output', type=Path, default=ROOT / 'dist' / 'origin-lore.json')
    args = parser.parse_args()
    result = build(m.RulesSource(args.source), json.loads(args.builder.read_text(encoding='utf-8')))
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('Lore:', ', '.join(f'{len(result[k])} {k}' for k in ('class', 'subclass', 'species', 'background')),
          '| filled-in rules:', len(result['rules']['species']), 'species,', len(result['rules']['background']), 'backgrounds')
