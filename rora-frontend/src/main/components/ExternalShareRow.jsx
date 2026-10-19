import { useRef, useState } from 'react';
import { Copy, Send } from 'lucide-react';
import instagram from './shareAssets/instagram.webp';
import tiktok from './shareAssets/tiktok.png';
import discord from './shareAssets/discord.png';
import { externalShare } from '../../platform/externalShare.js';
import { failRora } from '../../platform/confirmRora.js';

const artwork = { instagram, tiktok, discord };
const actions = [['copy', 'Copy link', Copy], ['share', 'Share to', Send], ['instagram', 'Instagram', null],
  ['tiktok', 'TikTok', null], ['x', 'X', null], ['discord', 'Discord', null]];
export default function ExternalShareRow({ url, disabled }) {
  const flight = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async action => {
    if (disabled || flight.current) return;
    flight.current = true; setBusy(true);
    try { await externalShare(action, url); }
    catch (error) {
      if (error?.name !== 'AbortError' && !/cancel/i.test(error?.message || '')) failRora('Could not share this link. Try again.');
    } finally { flight.current = false; setBusy(false); }
  };
  return <div className="main-share-external-row">{actions.map(([key, label, Icon]) =>
    <button key={key} type="button" disabled={disabled || busy} onClick={() => void run(key)}>
      <span className="main-share-external-icon">{Icon ? <Icon size={20} aria-hidden="true" /> : artwork[key] ? <img src={artwork[key]} alt="" width="26" height="26" /> : <span aria-hidden="true">𝕏</span>}</span><span>{label}</span>
    </button>)}</div>;
}
