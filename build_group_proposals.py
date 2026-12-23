"""Generate the offline group review reference, keeping personal records separate."""
import argparse,json
from pathlib import Path
from attribution.group_proposals import load_group_data
from attribution.portion_proposals import load_portion_data
from attribution.exercise_proposals import load_exercise_proposals
P=Path(__file__).parent

def main():
    a=argparse.ArgumentParser();a.add_argument('--check',action='store_true');args=a.parse_args()
    c,d=load_group_data();pc,pd=load_portion_data();ed=load_exercise_proposals()
    template=(P/'attribution/group-proposals.template.js').read_text()
    content=template.replace('__DATA__',json.dumps({'catalogue':c,'proposals':d,'portionCatalogue':pc,'previousProposals':pd,'currentProposals':ed,'emphasisProposals':json.loads((P/'attribution/anatomy_emphasis.json').read_text())},ensure_ascii=False,separators=(',',':')))
    dest=P/'static/group-proposals.js'
    if args.check:assert dest.read_text()==content,'Rebuild group proposal bundle'
    else:dest.write_text(content)
    print(f"{len(d['exercises'])} exact exercise references; {len(c['groups'])} taxonomy groups verified")
if __name__=='__main__':main()
