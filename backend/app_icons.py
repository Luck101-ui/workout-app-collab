"""Public, read-only Home Screen setup; never reads account or workout storage."""
import html
import json
import re
from urllib.parse import parse_qs, urlencode

from database import APIError
from startup_images import links as startup_links

ICONS = {'muscle': 'Muscle', 'dumbbell': 'Dumbbell', 'original': 'Original W'}


def selection(query):
    params = parse_qs(query, keep_blank_values=True)
    if set(params) - {'icon', 'space'} or any(len(v) != 1 for v in params.values()):
        raise APIError(400, 'icon_setup', 'Invalid icon setup link')
    icon = params.get('icon', ['original'])[0]
    space = params.get('space', ['/'])[0]
    if icon not in ICONS or (space != '/' and not re.fullmatch(r'/space/[a-z0-9-]+/[0-9]+/', space)):
        raise APIError(400, 'icon_setup', 'Invalid icon or account path')
    return icon, space


def image_url(icon, size):
    if icon == 'original':
        return f'/icon-{size}.png'
    version = 'v3' if icon == 'muscle' else 'v1'
    return f'/app-icons/{version}/{icon}-{size}.png'


def manifest(static_root, icon, space):
    data = json.loads((static_root / 'manifest.webmanifest').read_text())
    data.update(id=space, scope=space, start_url=space + '?' + urlencode({'appIcon': icon}))
    data['icons'] = [{'src': image_url(icon, size), 'sizes': f'{size}x{size}',
                      'type': 'image/png', 'purpose': 'any maskable'} for size in (192, 512)]
    return data


def setup_page(icon, space):
    name = ICONS[icon]
    manifest_url = html.escape('/api/app-icon-manifest?' + urlencode({'icon': icon, 'space': space}), quote=True)
    launch = html.escape(space + '?' + urlencode({'appIcon': icon}), quote=True)
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Workout</title><meta name="apple-mobile-web-app-title" content="Workout">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
{startup_links()}
<meta name="theme-color" content="#ffffff"><link rel="apple-touch-icon" href="{image_url(icon, 192)}">
<link rel="icon" type="image/png" href="{image_url(icon, 192)}"><link rel="manifest" href="{manifest_url}">
<style>*{{box-sizing:border-box}}body{{margin:0;background:#f5f5f3;color:#161616;font:17px/1.5 system-ui,sans-serif;padding:48px 24px;padding-top:max(48px,env(safe-area-inset-top))}}main{{max-width:460px;margin:auto}}img{{display:block;border:1px solid #d5d5d1;border-radius:28px;margin:0 0 24px}}h1{{font-size:30px;line-height:1.15;margin:0 0 12px}}h2{{font-size:18px}}p,li{{overflow-wrap:anywhere}}ol{{padding-left:24px}}li{{margin:12px 0}}a{{display:inline-block;color:#161616;padding:12px 0;font-weight:650}}.note{{font-size:14px;color:#51514d}}.card{{background:white;padding:20px;border:1px solid #deded8;border-radius:18px}}</style></head>
<body><main><img src="{image_url(icon, 512)}" alt="{name} icon preview" width="128" height="128">
<h1>Workout, your way.</h1><p>{name} is ready for your Home Screen.</p>
<div class="card"><h2>Add this icon in Safari</h2><ol><li>Open this setup page in Safari.</li><li>Tap Share, then Add to Home Screen.</li><li>Keep Open as Web App on if shown, then tap Add.</li></ol></div>
<p class="note">This does not change your existing Home Screen icon. Sync your workouts first, and keep your old app until the new one opens the correct account and shows your workouts. You may need your access code and to set device preferences again.</p>
<a href="{launch}">Open Workout</a><p class="note">Use Safari’s Share menu while on this setup page to install the selected icon.</p>
</main></body></html>'''
