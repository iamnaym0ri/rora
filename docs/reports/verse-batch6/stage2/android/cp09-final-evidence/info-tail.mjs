import {step,button,prefix,cap,back,tap,choose} from './flow.mjs';
button('Overview');prefix('Publish a new work');cap('row98-destination');back();cap('row98-back');
button('Insights');step('aria','Refresh insights');tap('document.querySelector("details summary")');cap('row101-history');back();button('Health');cap('row104-reentry');
