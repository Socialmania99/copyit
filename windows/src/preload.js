'use strict';
/* Preload: exposes one small, allow-listed bridge (window.copyitBridge) to Copyit's own pages.
   app/shim.js (loaded by the copyit:// protocol at the top of every page) builds the chrome.* API on top of it. */
const { contextBridge, ipcRenderer } = require('electron');

const kindArg = process.argv.find(a => a.startsWith('--copyit-kind='));
const kind = kindArg ? kindArg.slice('--copyit-kind='.length) : 'main';

const INVOKE = new Set([
  'st:get', 'st:set', 'st:remove', 'st:clear', 'st:bytes',
  'rt:send', 'rt:reply',
  'tabs:create', 'tabs:query', 'tabs:get', 'tabs:update', 'tabs:getCurrent',
  'win:create', 'win:getCurrent', 'win:update', 'win:closeSelf', 'panel:open', 'dnr:update',
  'desk:ocrScreen', 'desk:saveClipboardNow', 'desk:selfCopy', 'desk:status', 'desk:openDataFolder', 'desk:ocrImage',
  'desk:quit', 'desk:testHotkey', 'desk:wipeAll', 'desk:version', 'desk:openStartupSettings',
  'snip:init', 'snip:done',
  'desk:popupPin', 'cmp:open', 'cmp:mini', 'cmp:top', 'cmp:opacity', 'cmp:state', 'cmp:openDash', 'desk:snipText', 'desk:shotRegion', 'desk:shotFull', 'desk:toggleRecord',
  'cap:openStudio', 'cap:dirs', 'cap:openFolder', 'cap:pickDir', 'cap:sources', 'cap:shotScreen', 'cap:shotWindow', 'cap:shotRegion', 'cap:pickRegion',
  'cap:recBegin', 'cap:recChunk', 'cap:recEnd', 'cap:recBar', 'cap:showFile', 'cap:ffmpeg', 'cap:toMp4', 'cap:pickFfmpeg', 'cap:streamStart', 'cap:streamChunk', 'cap:streamStop',
  'cap:bubbleOpen', 'cap:bubbleClose', 'bub:ready', 'bub:drag', 'bub:size', 'bub:hide'
]);
const ON = new Set(['st:changed', 'rt:msg', 'desk:toast', 'desk:focus', 'cap:cmd', 'cap:streamState', 'bub:init']);

const info = ipcRenderer.sendSync('app:info');
info.kind = kind;

contextBridge.exposeInMainWorld('copyitBridge', {
  info,
  invoke: (channel, ...args) => INVOKE.has(channel) ? ipcRenderer.invoke(channel, ...args) : Promise.reject(new Error('blocked channel')),
  on: (channel, fn) => { if (ON.has(channel) && typeof fn === 'function') ipcRenderer.on(channel, (_e, ...a) => fn(...a)); }
});
