import {expect,test,vi} from 'vitest';
vi.mock('../roraArch/services/emailSender.js',()=>({sendTransactionalEmail:vi.fn()}));
const {createMediaOperatorAlert}=await import('../mediaArch/mediaOperatorAlert.js');
test('normal drain is quiet; persistent pending work alerts with no private details',async()=>{
 let at=0;const send=vi.fn(async()=>({sent:true}));
 const alert=createMediaOperatorAlert({env:{RORA_MEDIA_ALERT_EMAIL:'operator@example.test'},send,now:()=>at});
 await alert({pending:true});at=60000;await alert({pending:true});expect(send).not.toHaveBeenCalled();
 at=120000;await alert({pending:true});expect(send).toHaveBeenCalledTimes(1);
 expect(send.mock.calls[0][0]).toMatchObject({to:'operator@example.test',purpose:'media_cleanup_attention'});
 at=180000;await alert({failed:true});expect(send).toHaveBeenCalledTimes(1);
 at=1020000;await alert({failed:true});expect(send).toHaveBeenCalledTimes(2);
});
test('failed delivery retries after one minute and never claims success',async()=>{
 let at=0;const send=vi.fn().mockRejectedValueOnce(Error('synthetic')).mockResolvedValue({sent:true});
 const alert=createMediaOperatorAlert({env:{RORA_MEDIA_ALERT_EMAIL:'operator@example.test'},send,now:()=>at});
 await expect(alert({failed:true})).rejects.toThrow('synthetic');
 at=15000;await alert({failed:true});expect(send).toHaveBeenCalledTimes(1);
 at=60000;await alert({failed:true});expect(send).toHaveBeenCalledTimes(2);
});
test('healthy state resets pending timer; unconfigured or unaccepted route is explicit',async()=>{
 let at=0;const alert=createMediaOperatorAlert({env:{},now:()=>at});
 await alert({pending:true});at=60000;await alert({});at=120000;await alert({pending:true});
 at=240000;await expect(alert({pending:true})).rejects.toThrow('not configured');
 const rejected=createMediaOperatorAlert({env:{RORA_MEDIA_ALERT_EMAIL:'operator@example.test'},send:async()=>({sent:false})});
 await expect(rejected({failed:true})).rejects.toThrow('not accepted');
});
