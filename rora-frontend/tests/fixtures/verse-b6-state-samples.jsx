// Isolated state specimens; production never imports this module. Telemetry is
// the real component. Other specimens exercise the exact CSS text roles used
// by notice/resource/control branches without executing mutations.
import React from 'react';
import {createRoot} from 'react-dom/client';
import {TelemetryValue,TelemetryReadState,TelemetryAvailabilityState} from '../../src/blocks/features/commandPanelTelemetry.jsx';
export function mountCommandStates() {
 const panel=document.querySelector('.rd-command-page .v-command-panel');
 if(!panel||document.querySelector('[data-b6-state-samples]'))throw Error('Fresh isolated menu required');
 const host=document.createElement('div');host.dataset.b6StateSamples='true';host.style.cssText='padding:18px;display:grid;gap:16px;overflow:auto;min-height:0';
 panel.querySelector('.v-command-panel-body').style.display='none';
 panel.append(host);
 const dismiss=document.createElement('button');dismiss.textContent='Close state samples';dismiss.className='v-command-panel-resource-btn';dismiss.onclick=()=>{sampleRoot.unmount();host.remove();dismiss.remove();panel.querySelector('.v-command-panel-body').style.removeProperty('display');};panel.prepend(dismiss);
 const sampleRoot=createRoot(host);
 const reason=['read_failed','dependency_down','not_computed','backend_missing'];
 sampleRoot.render(<>
 <TelemetryReadState status="loading" label="activity"/>
 <TelemetryReadState status="error" error={{message:'This read failed. Your changes are still here.'}} onRetry={()=>{}}/>
 {reason.map(r=><section key={r}><TelemetryAvailabilityState telemetry={{available:false,reason:r}} onRetry={()=>{}}/><TelemetryValue envelope={{state:'unavailable',reason:r}} hideNotApplicable={false}/><div className={`v-command-panel-insights-note is-unavailable is-tone-${r==='read_failed'||r==='dependency_down'?'failed':r==='not_computed'?'pending':'not_here'}`}><strong>State note</strong><span>Explanation and next step</span></div></section>)}
 <TelemetryValue envelope={{state:'not_applicable'}} hideNotApplicable={false}/>
 <div className="v-command-panel-history-empty"><strong>No records</strong><span>Activity appears here.</span></div>
 <div className="v-command-panel-design-notice">Appearance notice</div>
 <div className="v-command-panel-design-notice" data-tone="success">Appearance saved</div>
 <div className="v-command-panel-members-feedback is-success">Member change confirmed</div>
 <div className="v-command-panel-members-feedback is-error">Member change failed</div>
 <div className="v-command-panel-resource-warning" data-tone="success"><strong>Resource ready</strong><small>Confirmed resource detail</small></div>
 {['degraded','deferred','disabled'].map(state=><span key={state} className={`v-command-panel-item-tag tag-status tag-${state}`}>{state}</span>)}
 <div className="v-command-panel-resource-warning"><strong>Resource warning</strong><small>Secondary warning detail</small></div>
 <div className="v-command-panel-resource-warning" data-tone="info"><strong>Resource notice</strong><small>Secondary information</small></div>
 <div className="v-command-panel-resource-error">Resource failed</div>
 <div className="v-command-panel-resource-empty">No resources</div>
 <div className="v-command-panel-insights-metric is-unavailable is-tone-failed"><span className="v-command-panel-insights-metric-value">Unavailable metric</span><small>Metric explanation</small></div>
 <button className="v-command-panel-item is-disabled" disabled><span className="v-command-panel-item-title">Unavailable command</span><span className="v-command-panel-item-desc">Permission needed</span></button>
 {['v-command-panel-control-command','v-command-panel-control-row-action','v-command-panel-control-submit','v-command-panel-resource-btn'].map(c=><button key={c} className={c} disabled>Disabled action</button>)}
 <div className="v-command-panel-setup-tasks"><button disabled>Setup unavailable</button></div>
 <div className="v-command-panel-design-tools-list"><button disabled>Design tool unavailable</button></div>
 <div className="v-command-panel-member-inline-tools"><button disabled>Member tool unavailable</button></div>
 <div className="v-command-panel-audience-actions"><button disabled>Member action unavailable</button></div>
 <div className="v-command-panel-lifecycle"><button disabled>Lifecycle unavailable</button></div>
 <div className="v-command-panel-resource-pack-row" data-compatible="false"><span className="v-command-panel-resource-tags"><span data-compatible="false">Incompatible</span></span></div>
 <div className="v-command-panel-health-probe" data-freshness="not_probed">Not checked</div>
 <span className="v-command-panel-history-timestamp is-not_applicable">No timestamp</span>
 </>);
 return host;
}
export function installStateSampleControl(){
 const observer=new MutationObserver(()=>{
 const panel=document.querySelector('.rd-command-page .v-command-panel');
 if(!panel||panel.querySelector('[data-b6-state-launcher]'))return;
 const button=document.createElement('button');button.dataset.b6StateLauncher='true';button.textContent='Colour state samples';button.className='v-command-panel-section-btn';button.onclick=()=>mountCommandStates();panel.querySelector('.v-command-panel-section-nav').append(button);
 });observer.observe(document.documentElement,{subtree:true,childList:true});
}
