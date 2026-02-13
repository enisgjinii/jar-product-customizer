#!/usr/bin/env python3
"""Generate models-data.json from the public/models directory."""
import json
import os
import urllib.parse

MODELS_DIR = os.path.join(os.path.dirname(__file__), '..', 'public', 'models')
OUTPUT_PATH = os.path.join(os.path.dirname(__file__), '..', 'lib', 'models-data.json')
BASE_URL = '/models/'


def load_existing():
    """Load existing data to preserve custom fields."""
    try:
        with open(OUTPUT_PATH) as f:
            data = json.load(f)
        lookup = {}
        for cat in data:
            for model in cat.get('models', []):
                lookup[model['path']] = model
        return lookup
    except Exception:
        return {}


def scan_dir(dir_path, url_prefix):
    """Recursively scan for .glb files."""
    models = []
    try:
        entries = sorted(os.listdir(dir_path))
    except OSError:
        return models

    for entry in entries:
        full_path = os.path.join(dir_path, entry)
        if os.path.isdir(full_path):
            sub_url = url_prefix + urllib.parse.quote(entry, safe='') + '/'
            models.extend(scan_dir(full_path, sub_url))
        elif entry.lower().endswith('.glb'):
            name = entry.rsplit('.', 1)[0].strip()
            path = url_prefix + urllib.parse.quote(entry, safe='')
            models.append({"name": name, "path": path})

    return models


def main():
    existing = load_existing()
    models_dir = os.path.abspath(MODELS_DIR)
    all_categories = []

    for dir_name in sorted(os.listdir(models_dir)):
        dir_path = os.path.join(models_dir, dir_name)
        if not os.path.isdir(dir_path):
            continue

        url_prefix = BASE_URL + urllib.parse.quote(dir_name, safe='') + '/'
        models = scan_dir(dir_path, url_prefix)

        # Preserve existing metadata
        for i, m in enumerate(models):
            if m['path'] in existing:
                merged = existing[m['path']].copy()
                models[i] = merged

        if models:
            all_categories.append({"name": dir_name, "models": models})

    with open(OUTPUT_PATH, 'w') as f:
        json.dump(all_categories, f, indent=2)

    total = sum(len(c['models']) for c in all_categories)
    print(f"Written {len(all_categories)} categories, {total} models total")
    for c in all_categories:
        print(f"  {c['name']}: {len(c['models'])} models")


if __name__ == '__main__':
    main()
