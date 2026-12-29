"""Generate the offline group review reference, keeping personal records separate."""
import argparse,json
from pathlib import Path
from attribution.group_proposals import load_group_data
from attribution.portion_proposals import load_portion_data
from attribution.exercise_proposals import load_exercise_proposals
P=Path(__file__).parent

def review_checks(base, supplement):
    # The app may sync from an older seed. The build must still cover the
    # exact current catalogue without publishing the two legacy custom IDs.
    seed = json.loads((P / 'seed_exercises.json').read_text())
    names = {e['id']: e['name'] for e in seed}
    additions = supplement['exercises']
    assert set(additions) == set(names) - base['exercises'].keys()
    assert all(p['name'] == names[ident] and p['roles'] for ident, p in additions.items())
    checks = json.loads((P / 'attribution/guidance/checks.json').read_text())
    assert checks['proposal_version'] == base['version'] and checks['reviewed_on']
    assert not checks['sources'].keys() & base['sources'].keys()
    assert all(s['url'].startswith('https://') and s['kind'] and s['summary'] and s['label']
               for s in checks['sources'].values())
    expected = {i for i, p in base['exercises'].items() if p.get('attention')}
    seen = set()
    for check in checks['checks']:
        assert check['text'] and check['exercises']
        assert set(check['sources']) <= base['sources'].keys() | checks['sources'].keys()
        for ident in check['exercises']:
            assert ident in names and ident not in seen
            seen.add(ident)
    assert seen == expected, seen ^ expected
    return checks


def main():
    a=argparse.ArgumentParser();a.add_argument('--check',action='store_true');args=a.parse_args()
    c,d=load_group_data();pc,pd=load_portion_data();ed=load_exercise_proposals()
    supplement=ed.pop('supplement')
    checks=review_checks(ed,supplement)
    template=(P/'attribution/group-proposals.template.js').read_text()
    content=template.replace('__DATA__',json.dumps({'catalogue':c,'proposals':d,'portionCatalogue':pc,'previousProposals':pd,'currentProposals':ed,'supplement':supplement,'reviewChecks':checks,'emphasisProposals':json.loads((P/'attribution/anatomy_emphasis.json').read_text())},ensure_ascii=False,separators=(',',':')))
    dest=P/'static/group-proposals.js'
    if args.check:assert dest.read_text()==content,'Rebuild group proposal bundle'
    else:dest.write_text(content)
    print(f"{len(ed['exercises'])} existing and {len(supplement['exercises'])} new references, {len(c['groups'])} groups verified")
if __name__=='__main__':main()
