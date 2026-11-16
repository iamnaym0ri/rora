import {test,expect,vi} from 'vitest';
import {generatePlan} from '../verseArch/translation/core/planner.mjs';
import {assertLegalInputBoundary,assertLegalProviderBoundary} from '../intelligenceArch/contract/legalInputBoundary.mjs';
test('setup provider receives creative description, no unrelated account fields',async()=>{
 let captured;
 const provider={generateStructured:vi.fn(async args=>{captured=args;throw Object.assign(Error('synthetic timeout'),{code:'model_provider_timeout'});})};
 try{await generatePlan({description:'A quiet archive of hiking postcards and route stories.',provider,name:'UNRELATED_NAME',email:'PRIVATE_EMAIL',privateMessages:['PRIVATE_MESSAGE']});}catch{}
 expect(captured.userPrompt).toContain('hiking postcards');expect(JSON.stringify(captured)).not.toMatch(/UNRELATED_NAME|PRIVATE_EMAIL|PRIVATE_MESSAGE/);
});
test('optional workloads, image inputs and undisclosed fallback remain blocked before dispatch',()=>{
 for(const workload of ['aesthetic_naming','observability'])expect(()=>assertLegalInputBoundary({workload})).toThrow();
 expect(()=>assertLegalInputBoundary({workload:'translation',content:[{type:'image_url'}]})).toThrow();
 // Release 2.2.19g: the named recipient is Anthropic; OpenAI is now the undisclosed one.
 expect(()=>assertLegalProviderBoundary('translation','openai')).toThrow();
 expect(()=>assertLegalProviderBoundary('translation','anthropic')).not.toThrow();
});
