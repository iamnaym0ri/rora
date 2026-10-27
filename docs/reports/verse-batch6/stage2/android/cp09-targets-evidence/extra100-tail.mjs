import {step,button,prefix,cap,back} from './flow.mjs';
cap('extra-100-create-room');back();prefix('Welcome');cap('extra-100-edit-room');back();prefix('#start-here');cap('extra-100-edit-channel');back();prefix('Open access requests');cap('extra-100-access');
step('goto','Reports Reader');prefix('Price list');cap('extra-100-report-detail');button('Resolve report');cap('extra-100-report-decision');
step('goto','Reader member');step('aria','Open Verse menu');prefix('Report');prefix('RReport this archive');cap('extra-100-report-sheet');back();
