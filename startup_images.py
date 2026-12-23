"""Versioned iOS launch artwork shared by the app and Home Screen installer.

PNG artwork is generated explicitly by build_startup_images.cjs, never on a
request. All paths are public static assets; account/storage state is not read.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import struct

STATIC = Path(__file__).with_name('static')
VERSION = 'v1'
# CSS screen width, height, device pixel ratio. Portrait and landscape are
# explicit: iOS requires an exact image size, not a scalable square app icon.
SCREENS = (
    (320, 568, 2), (375, 667, 2), (414, 736, 3),
    (375, 812, 3), (390, 844, 3), (414, 896, 2), (414, 896, 3),
    (393, 852, 3), (402, 874, 3), (420, 912, 3),
    (428, 926, 3), (430, 932, 3), (440, 956, 3),
    (768, 1024, 2), (810, 1080, 2), (820, 1180, 2), (834, 1194, 2),
    (834, 1112, 2), (744, 1133, 2), (1024, 1366, 2),
    (1032, 1376, 2), (834, 1210, 2),
)


def images():
    entries = []
    for width, height, scale in SCREENS:
        for orientation in ('portrait', 'landscape'):
            w, h = (width, height) if orientation == 'portrait' else (height, width)
            entries.append(dict(width=w, height=h, scale=scale,
                url=f'/startup-images/{VERSION}/{w * scale}x{h * scale}.png',
                media=f'(device-width: {width}px) and (device-height: {height}px) '
                      f'and (-webkit-device-pixel-ratio: {scale}) and (orientation: {orientation})'))
    return entries


def links():
    return '\n'.join(f'  <link rel="apple-touch-startup-image" media="{entry["media"]}" href="{entry["url"]}">\n'
                     f'  <link rel="preload" as="image" fetchpriority="high" media="{entry["media"]}" href="{entry["url"]}">'
                     for entry in images())


def artwork():
    index = (STATIC / 'index.html').read_text()
    css = re.search(r'<style id="startup-critical">(.*?)</style>', index, re.S).group(1)
    markup = re.search(r'<main id="app-launch".*?</main>', index, re.S).group(0)
    return css, markup


def check():
    index = (STATIC / 'index.html').read_text()
    assert '<!-- ios-startup-images -->\n' + links() + '\n  <!-- /ios-startup-images -->' in index
    sw = (STATIC / 'sw.js').read_text()
    assert 'const STARTUP_IMAGES=' + json.dumps([entry['url'] for entry in images()], separators=(',', ':')) + ';' in sw
    assert '...STARTUP_IMAGES' in sw, 'Startup images must remain available offline'
    manifest = json.loads((STATIC / 'startup-images' / VERSION / 'manifest.json').read_text())
    assert manifest['artwork_sha256'] == hashlib.sha256('\n'.join(artwork()).encode()).hexdigest(), 'Regenerate with a new startup image version after changing the launch artwork'
    expected = images()
    assert len({entry['url'] for entry in expected}) == len(expected), 'Image filenames must be unique'
    assert len(manifest['images']) == len(expected)
    for entry, saved in zip(expected, manifest['images']):
        assert {k: saved[k] for k in entry} == entry
        data = (STATIC / entry['url'].lstrip('/')).read_bytes()
        assert data[:8] == b'\x89PNG\r\n\x1a\n'
        assert struct.unpack('>II', data[16:24]) == (entry['width'] * entry['scale'], entry['height'] * entry['scale'])
        assert hashlib.sha256(data).hexdigest() == saved['sha256']
    print(f'iOS launch {VERSION}: {len(expected)} exact-size images, app/install metadata and offline declarations verified')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json', action='store_true')
    parser.add_argument('--write-links', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    if args.json:
        css, markup = artwork()
        print(json.dumps(dict(images=images(), css=css, markup=markup,
            artwork_sha256=hashlib.sha256((css + '\n' + markup).encode()).hexdigest())))
    elif args.write_links:
        path = STATIC / 'index.html'
        text = path.read_text()
        block = '<!-- ios-startup-images -->\n' + links() + '\n  <!-- /ios-startup-images -->'
        if '<!-- ios-startup-images -->' in text:
            text = re.sub(r'<!-- ios-startup-images -->.*?<!-- /ios-startup-images -->', block, text, flags=re.S)
        else:
            text = text.replace('  <link rel="apple-touch-icon"', '  ' + block + '\n  <link rel="apple-touch-icon"', 1)
        path.write_text(text)
        path = STATIC / 'sw.js'
        text = path.read_text()
        declaration = 'const STARTUP_IMAGES=' + json.dumps([entry['url'] for entry in images()], separators=(',', ':')) + ';'
        if 'const STARTUP_IMAGES=' in text:
            text = re.sub(r'const STARTUP_IMAGES=.*?;', declaration, text)
        else:
            text = text.replace('const FILES=', declaration + '\nconst FILES=')
            text = text.replace("const FILES=['/','/index.html',", "const FILES=['/','/index.html',...STARTUP_IMAGES,")
        path.write_text(text)
    else:
        check()
