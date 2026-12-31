"""Pair an existing hosted identity before the private profile first opens Social.

Run inside the API container with --private-space and --generation from the
account's private invitation. The hosted account holder supplies their own code.
This procedure never creates a friend link or copies workouts.
"""
import argparse
import getpass
import re
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from postgres import PostgresAccounts


def link_existing(accounts,space,generation,credential):
    if not re.fullmatch(r'[a-z0-9-]{1,128}',space) or generation<1:
        raise ValueError('Choose a valid private profile and generation.')
    with accounts.connect() as c:
        c.execute('SELECT pg_advisory_xact_lock(85031704)')
        person=c.execute("SELECT id,generation FROM spaces WHERE token_hash=? AND active AND kind<>'demo' AND (kind='owner' OR consent IS NOT NULL)",
                         (accounts.digest(credential),)).fetchone()
        if not person:
            raise ValueError('The hosted account is unavailable. Check its private sign-in code.')
        prior=c.execute('SELECT account_id,generation FROM workout.social_account_links WHERE source_space=? AND source_generation=?',
                        (space,generation)).fetchone()
        if prior and (prior[0],prior[1])==(person[0],person[1]):
            return
        if prior or c.execute('SELECT 1 FROM workout.social_account_links WHERE account_id=? AND generation=?',
                              (person[0],person[1])).fetchone():
            raise ValueError('A profile is already paired. Existing identities and history were preserved.')
        c.execute('INSERT INTO workout.social_account_links(source_space,source_generation,account_id,generation) VALUES(?,?,?,?)',
                  (space,generation,person[0],person[1]))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--private-space',required=True)
    parser.add_argument('--generation',required=True,type=int)
    args=parser.parse_args()
    try:
        link_existing(PostgresAccounts(),args.private_space,args.generation,getpass.getpass('Existing hosted profile access code: '))
    except ValueError as error:
        parser.exit(1,str(error)+'\n')
    print('Existing hosted social identity linked.')
