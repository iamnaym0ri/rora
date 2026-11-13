import { useRef, useState } from 'react';
import { Copy, Send } from 'lucide-react';
import instagram from './shareAssets/instagram.webp';
import discord from './shareAssets/discord.png';
import { externalShare } from '../../platform/externalShare.js';
import { failRora } from '../../platform/confirmRora.js';

// 2.2.17 item 4 (owner): TikTok was a padded raster and X a text glyph, so both
// sat off-size and off-centre. They are now vector marks drawn in the same
// 26px box as the other logos, centred by the same grid.
const TIKTOK_PATH = 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z';
const X_PATH = 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z';
const TikTokMark = () => <svg className="main-share-external-mark" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
  <path d={TIKTOK_PATH} fill="#25F4EE" transform="translate(-0.7 -0.7)" />
  <path d={TIKTOK_PATH} fill="#FE2C55" transform="translate(0.7 0.7)" />
  <path d={TIKTOK_PATH} fill="#fff" />
</svg>;
const XMark = () => <svg className="main-share-external-mark" viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" focusable="false">
  <path d={X_PATH} fill="#fff" />
</svg>;

const artwork = { instagram, discord };
const marks = { tiktok: TikTokMark, x: XMark };
const actions = [['copy', 'Copy link', Copy], ['share', 'Share to', Send], ['instagram', 'Instagram', null],
  ['tiktok', 'TikTok', null], ['x', 'X', null], ['discord', 'Discord', null]];
export default function ExternalShareRow({ url, disabled, onTap }) {
  const flight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [countError, setCountError] = useState('');
  const run = async action => {
    if (disabled || flight.current) return;
    flight.current = true; setBusy(true);
    // Don't delay the native handoff or count again when it falls back to Share to.
    setCountError('');
    if (onTap) void Promise.resolve(onTap(action)).catch(() => setCountError('Could not update the share count.'));
    try { await externalShare(action, url); }
    catch (error) {
      if (error?.name !== 'AbortError' && !/cancel/i.test(error?.message || '')) failRora('Could not share this link. Try again.');
    } finally { flight.current = false; setBusy(false); }
  };
  return <><div className="main-share-external-row">{actions.map(([key, label, Icon]) => {
    const Mark = marks[key];
    return <button key={key} type="button" disabled={disabled || busy} onClick={() => void run(key)}>
      <span className="main-share-external-icon"><span className="main-share-external-glyph">{Icon ? <Icon size={20} aria-hidden="true" />
        : Mark ? <Mark /> : <img src={artwork[key]} alt="" width="26" height="26" />}</span></span><span>{label}</span>
    </button>;
  })}</div>{countError ? <p role="status">{countError}</p> : null}</>;
}
