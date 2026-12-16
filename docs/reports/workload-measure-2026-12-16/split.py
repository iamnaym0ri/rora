import subprocess,re,collections
out=subprocess.run(['docker','logs','supabase-envoy'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,errors='replace').stdout.split('\n')
rx=re.compile(r'^(\S+) - - \[([^\]]+)\] "(\S+) (\S+) [^"]*" (\d+) (\d+|-) "[^"]*" "([^"]*)"')
G=[('call lifecycle',r'drain_call_webhooks_v2|expire_unanswered_calls_v2|/call_sessions'),
('push dispatcher',r'push_'),
('post publication',r'claim_post_publication_events|finish_post_publication|post_publication'),
('media cleanup',r'media_cache_runtime_ready|prune_media_support|media_invalidation|prune_completed_media|media_delivery_|claim_media_removal|claim_media_object_cleanup|expired_media_upload|media_upload|prune_gif|gif_|finish_media|staged'),
('media safety drainer',r'media_safety_claim_release_outbox'),
('essential workers',r'essential_worker|/rpc/prune_|run_learning|blocked_call|account_lifecycle_notices|account_deletion|held_text|parent_link|mobile_retention|expire_verse_dm|client_operation|retention|legal_|known_content|account_age'),
('config poller+drift',r'event_consumer_cursors|/verse_events|verse_config_revisions|/verses$|verse_configs|verse_recipe_instances|channel_hub_attachment'),
('uptime',r'uptime_'),('db outage alert + /health',r'/rora$'),
('observer, automation, probes',r'platform_|/storage/v1/object/list|control_plane|automation|username_reserv|privileged_sessions|privilege_audit|embedding_jobs|backer_claim|interpretation|verse_service|system_settings|rora_support|observer|/session')]
C=collections.Counter();B=collections.Counter();O=collections.Counter();M=collections.Counter();n=0;ts=[]
for l in out:
    m=rx.match(l)
    if not m: continue
    ip,t,me,p,st,by,ua=m.groups(); p=p.split('?')[0]; n+=1; M[t[:17]]+=1; ts.append(t)
    g=next((g for g,r in G if re.search(r,p)),'other'); C[g]+=1; B[g]+=int(by) if by.isdigit() else 0
    if g=='other': O[me+' '+p]+=1
mins=len(M); print(n,mins,ts[0],ts[-1],'bytes',sum(B.values()))
for g,c in C.most_common(): print(f'{g:32} {c:7} {100*c/n:5.1f}% {c/mins:6.1f}/min {B[g]/1e6:7.1f} MB')
print(O.most_common(25))
