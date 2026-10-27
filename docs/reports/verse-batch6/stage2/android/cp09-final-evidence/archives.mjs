import {step,button,prefix,cap,back} from './flow.mjs';
cap('row122-confirm');button('Yes, do it');cap('row122-saved');back();cap('row122-fresh');
step('goto','Hub controls');prefix('#general');button('Archive channel');cap('row130-confirm');button('Yes, do it');cap('row130-saved');back();cap('row130-fresh');
step('goto','Hub insights');cap('row102-entry');
