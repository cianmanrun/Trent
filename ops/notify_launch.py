"""Mirror a public Git commit pointer, never credentials or signing material."""
import json, os, re, shutil, subprocess, sys
from pathlib import Path

REF = 'pogzvrauvophhmeqxhsj'

def cli():
    tool = os.getenv('SUPABASE_CLI') or shutil.which('supabase')
    if tool:
        return [tool]
    if os.name == 'nt':
        # Only use an already installed CLI. Do not install packages during publication.
        return ['npx.cmd', '--offline', '--yes', 'supabase']
    return ['npx', '--offline', '--yes', 'supabase']

def notify(revision, commit):
    if type(revision) is not int or not 0 < revision < 2**31 or not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('Invalid oracle revision')
    sql = f"""insert into public.trent_config_v1 as t (revision,git_commit)
    values ({revision},'{commit}')
    on conflict (singleton) do update set revision=excluded.revision, git_commit=excluded.git_commit
    where t.revision<excluded.revision or
    (t.revision=excluded.revision and t.git_commit=excluded.git_commit)
    returning revision;"""
    cmd = cli()+['db','query','--remote='+REF,'--yes','--output','json',' '.join(sql.split())]
    r = subprocess.run(cmd, cwd=Path(__file__).resolve().parent.parent,
                       check=True, capture_output=True, timeout=18)
    if json.loads(r.stdout)['rows'] != [{'revision':revision}]:
        raise RuntimeError('A different or newer revision has already been mirrored')
    print('Read-only launch feed updated to revision', revision, flush=True)

if __name__ == '__main__':
    # Recover a failed notification from the latest committed oracle snapshot.
    import base64
    repo = 'repos/cianmanrun/Trent/'
    def gh(path):
        return json.loads(subprocess.check_output(['gh','api',repo+path]))
    commit = gh('commits?sha=oracle&path=config.json&per_page=1')[0]['sha']
    cfg = json.loads(base64.b64decode(gh('contents/config.json?ref='+commit)['content']))
    notify(cfg['revision'],commit)
