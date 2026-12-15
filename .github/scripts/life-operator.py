"""Only classify the approved single call; no response body, account details, URLs or raw logs leave production."""
import datetime, json, re, sqlite3, subprocess
from pathlib import Path

begin="2026-12-15T04:32:00Z"
end="2026-12-15T04:37:00Z"
def logs(service):
    proc=subprocess.run(["docker","logs","--timestamps","--since",begin,"--until",end,"--tail","3000",service],timeout=12,capture_output=True)
    assert proc.returncode==0
    return (proc.stdout+proc.stderr).decode("utf8","replace").splitlines()

main=logs("parallellines-api-1")
for line in main:
    if "/parallel-life/" in line and ("quote" in line or "render" in line):
        print("LIFE CHECK",line[:19],"quote" if "/quote" in line else "render",re.findall(r"(?:status_code\D{1,9}|HTTP/1.1.\s)(\d{3})",line),re.findall(r"duration_ms\D{1,8}([0-9.]+)",line))

gw=logs("pl-official-candidate-20261030-newapi-1")
for line in gw:
    if "[GIN]" not in line or "/images/edits" not in line:continue
    parts=line.split("|")
    if len(parts)<7:continue
    rid=parts[2].strip()
    if not re.fullmatch(r"[a-zA-Z0-9_-]{10,80}",rid):continue
    related="\n".join(v for v in gw if rid in v)
    keys=("返还预扣费","信任且不需要预扣费","需要预扣费","funding=wallet","do request failed","invalid image response","Workspace model request failed","bad response status code","timeout","invalid_request_error","unsupported","insufficient_user_quota","quota_exceeded","access_denied","content_policy","organization","verified","invalid_image","model_not_found","failed to parse","not supported","invalid_api_key","forbidden","permission","invalid_request","status 400")
    print("LIFE CHECK",line[:19],parts[3].strip() if parts[3].strip().isdigit() else "-",re.sub(r"[^0-9.msµ]","",parts[4])[:15],[key for key in keys if key in related])
print("LIFE CHECK refund errors",sum("error refunding" in v.lower() for v in gw))
db=sqlite3.connect("file:/data/candidates/pl-official-candidate-20261030/newapi/new-api.db?mode=ro",uri=True,timeout=3)
low,high=[int(datetime.datetime.fromisoformat(x.replace("Z","+00:00")).timestamp()) for x in (begin,end)]
counts=db.execute("""SELECT type,count(*),sum(quota) FROM logs WHERE created_at BETWEEN ? AND ? AND token_name='Workspace AI internal' AND model_name='gpt-image-1.5' GROUP BY type""",(low,high)).fetchall()
print("LIFE CHECK type-count-quota",counts)
db.close()
