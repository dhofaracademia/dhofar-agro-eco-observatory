import json,sys
from datetime import datetime,timezone

def stale(value,now):
    return not value or (now-datetime.fromisoformat(value)).total_seconds()>=72*3600

if __name__=='__main__':
    with open('app/public/data/meta/monitor_status.json') as f:
        print(int(stale(json.load(f).get('last_success_at'),datetime.now(timezone.utc))))
