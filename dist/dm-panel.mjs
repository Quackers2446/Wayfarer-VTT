// The one line players read while the DM is the one moving. The DM's own controls are in the side panel
// (table-screen.mjs).
import {escape} from './format.mjs';

export const renderDmNotice=name=>'<div class="dm-panel dm-notice" role="status"><p>The DM is playing '+escape(name)+'.</p></div>';
