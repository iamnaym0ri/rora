import {step,button,prefix,cap,back,text,tap} from './flow.mjs';
text(`document.querySelector('input[aria-label="Channel name"]')`,' revised');back();text('document.querySelector("input[aria-label=Topic]")',' Synthetic topic');back();step('aria','Who can post');cap('row128-picker');
