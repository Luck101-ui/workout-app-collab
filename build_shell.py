"""Package a versioned static shell; never reuse a version after deployment."""
import argparse
import ast
import json
import re
import subprocess
import sys
from pathlib import Path

STATIC = Path(__file__).with_name('static')
FILES = ('subscriptions.js', 'axo-bank.js', 'axo-replies.js', 'axo-manual.js', 'axo-guide.js', 'axo-language.js', 'axo-drawer.js', 'axo-dictation.js', 'axo-calendar.js', 'axo-intents.js', 'axo-actions.js', 'axo-drafts.js','axo-training.js', 'ask-axo.js', 'ask-axo.css', 'ui-contracts.js', 'ui-components.js', 'ui-overlays.js', 'time-periods.js', 'needs-model.js', 'needs-widgets.js', 'needs-widgets.css', 'startup.js', 'setup-previews/distribution.svg', 'setup-previews/monthly.svg', 'setup-previews/weekly.svg', 'setup-previews/templates.svg', 'app-icons.js', 'anatomy-preview.webp','widget-previews/explore.png','widget-previews/sets.png','widget-previews/recent.png','widget-previews/ATTRIBUTION.md', 'adaptive.js', 'adaptive-ui.js', 'reorder.js', 'widget-editor.js', 'gestures.js','exercise-identity.js','disciplines.js', 'exercise-collections.js', 'manual-data.js', 'manual-reader.js', 'manual.css', 'manual.html', 'accounts.js', 'accounts.css', 'flourish-model.js', 'flourish-studio.js', 'flourish-studio.css', 'import-sources.js', 'import-model.js', 'import-ui.js', 'import-catalogue.json', 'nutrition-model.js', 'nutrition-ui.js', 'nutrition.css', 'focus-model.js', 'focus-widgets.js', 'focus-widgets.css', 'widget-inspector.js', 'widget-inspector.css', 'exercise-analytics.js', 'flourishes.js', 'contact-photos.js', 'sharing.js','friend-presence.js','friend-profile.js', 'friend-profile.css', 'avatars.js', 'avatars.css', 'social-demo.js', 'workout-jam.js','train-together.js', 'library-browser.js', 'library-browser.css', 'setup-application.js', 'setup-preview.js', 'onboarding.js', 'onboarding.css', 'group-proposals.js', 'taxonomy.js', 'muscle-accounting.js','analytics/basic.js', 'analytics/basic-ui.js', 'group-modules.js','group-modules-ui.js','groups.js', 'groups-store.js', 'activity-feed.js', 'vendor/friend-qr/qr.js', 'friend-invites.js', 'groups-ui.js', 'groups.css', 'profile.js', 'profile-ui.js', 'profile-widgets.js', 'setting-catalogue.js','tracking.js', 'set-keypad.js', 'chat-viewport.js', 'setup-context.js','mapping.js', 'mapping-ui.js', 'anatomy-settings.js', 'split-catalogue.js', 'split-library.js', 'dashboard.js', 'dashboard-browser.js', 'dashboard-presets.js', 'analytics/core.js', 'appearance.js','typewriter-fonts.css', 'iAWriterQuattroS-Regular.woff2', 'iAWriterQuattroS-Bold.woff2', 'iAWriterMonoS-Regular.woff2', 'themes.css', 'exercise-details.js', 'exercise-records.js', 'record-book.js','record-book-ui.js', 'anatomy-launcher.js', 'classification.js', 'style.css', 'effort.css', 'set-keypad.css', 'motion.css', 'planner.css', 'store.js', 'updates.js', 'motion.js', 'planner.js', 'planner-ui.js', 'weekly-ui.js', 'setup.js', 'app.js', 'analytics/shared.js', 'analytics/progression.js', 'analytics/volume.js', 'analytics/ui.js', 'analytics/style.css')

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify without changing generated files')
    args = parser.parse_args()
    catalogue = json.loads((STATIC.parent/'backend/axo_settings.json').read_text())
    bindings = [entry['preference'] for entry in catalogue.values()]
    assert len(bindings) == len(set(bindings)) and all(entry.get('requires', key) in catalogue for key, entry in catalogue.items())
    catalogue_js = '// Generated from backend/axo_settings.json by build_shell.py.\nwindow.WorkoutSettingCatalogue = ' + json.dumps(catalogue, indent=2) + ';\n'
    target = STATIC/'setting-catalogue.js'
    if args.check:
        assert target.read_text() == catalogue_js, 'Rebuild the settings catalogue'
    else:
        target.write_text(catalogue_js)
    subprocess.run([sys.executable, '-B', str(STATIC.parent/'build_exercise_identity.py'), *(['--check'] if args.check else [])], check=True)
    subprocess.run([sys.executable, '-B', str(STATIC.parent/'ui/audit.py'), *(['--check'] if args.check else [])], check=True)
    # The tiny clock is part of the first document, not a readiness dependency.
    # Its exact bytes are authorized by the server's scoped CSP hash.
    startup = (STATIC/'startup.js').read_text()
    assert '</script' not in startup.lower(), 'Launch controller must be safe to embed'
    index_path = STATIC/'index.html'
    index_text = index_path.read_text()
    embedded = re.sub(r'(<script id="startup-controller"[^>]*>).*?(</script>)',
                      lambda m: m[1] + startup + m[2], index_text, flags=re.S)
    assert embedded != index_text or startup in index_text, 'Missing inline launch controller'
    if args.check:
        assert embedded == index_text, 'Rebuild the inline launch controller'
    else:
        index_path.write_text(embedded)
    subprocess.run([sys.executable, '-B', str(STATIC.parent/'startup_images.py'), '--check'], check=True)
    subprocess.run([sys.executable, "-B", str(STATIC.parent/"build_disciplines.py"), *(["--check"] if args.check else [])], check=True)
    subprocess.run([sys.executable, "-B", str(STATIC.parent/"build_manual.py"), *(["--check"] if args.check else [])], check=True)
    subprocess.run([sys.executable, '-B', str(STATIC.parent/'build_axo_help.py'), '--check'], check=True)
    version = re.search(r"const VERSION=['\"]([A-Za-z0-9._-]+)['\"]", (STATIC/'sw.js').read_text()).group(1)
    assert (STATIC.parent/"manual"/"VERSION").read_text().strip() == version, "Manual edition must match the app release"
    offline_assets = ast.literal_eval(re.search(r'const ASSETS=(\[[^;]+\]);', (STATIC/'sw.js').read_text()).group(1))
    assert len(offline_assets) == len(set(offline_assets)) and set(offline_assets) == set(FILES), 'Offline precache must contain every core asset exactly once'
    index = (STATIC/'index.html').read_text()
    assert f'name="workout-release" content="{version}"' in index
    for file, declaration in [('updates.js', 'REVISION'), ('app.js', 'APP_RELEASE')]:
        assert f"const {declaration}='{version}';" in (STATIC/file).read_text(), f'{file} has a different release'
    bundle = STATIC/'releases'/version
    for file in FILES:
        existing=bundle/file
        if not args.check and existing.exists() and existing.read_bytes() != (STATIC/file).read_bytes():
            raise SystemExit(f'Release {version} already exists with different bytes. Bump the release; never overwrite a published bundle.')
    if not args.check:
        bundle.mkdir(parents=True, exist_ok=True)
    for file in FILES:
        assert f'/releases/{version}/{file}' in index, f'Unversioned index reference: {file}'
        source = (STATIC/file).read_bytes()
        if args.check:
            assert (bundle/file).read_bytes() == source, f'Rebuild shell: {file}'
        else:
            (bundle/file).parent.mkdir(parents=True, exist_ok=True)
            (bundle/file).write_bytes(source)
    print(f'{version}: {len(FILES)} assets ' + ('verified' if args.check else 'packaged'))

if __name__ == '__main__':
    main()
