"""Synthetic server-shaped profiles for the NR-1 input review; data only."""
import pathlib,json,sys
p=pathlib.Path(sys.argv[1]);d=json.loads(p.read_text())
for v in d['variants']:
 if not v.get('channelHub'):continue
 vid=v['id']
 for key,response in v['responses'].items():
  if '/context/people' in key and '&older' not in key:
   member=response['data']['members'][0];member.update({'subaccountId':9001,'displayName':'Fixture Curator','isSelf':True});member['profileIntent']['target']['subaccountId']=9001
 profile={'kind':'channel_hub.member_profile','version':1,'verseId':vid,'subaccountId':9001,'identity':{'displayName':'Fixture Curator','avatarAvailability':'absent','bannerAvailability':'absent'},'content':{'bio':'An isolated curator profile for native input review.','music':{'note':'Quiet listening.','favoriteArtists':['Synthetic artist'],'favoriteGenres':['Ambient']}},'membership':{'displayRole':'owner','membershipState':'active','joinedAt':'2026-03-04T10:00:00.000Z','presence':'active'},'appearance':{'appearanceSource':'recipe_default'},'viewer':{'relationship':'self','editableFields':['identity.displayName','identity.avatar','identity.banner','content.bio','content.music','appearance.profileBackgroundPaint'],'availableActions':[{'id':'profile.edit','label':'Edit profile','severity':'primary'}]},'freshness':{'generatedAt':'2026-10-21T00:00:00.000Z','profileRevision':4}}
 v['responses'][f'/verses/{vid}/channel-hub/profile/9001']={'status':200,'data':{'profile':profile}}
p.write_text(json.dumps(d));print('Added synthetic own-profile projections to all Hub fixtures. Writes still refused.')
