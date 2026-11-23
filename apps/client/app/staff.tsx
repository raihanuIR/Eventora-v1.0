import React from 'react';
import { Page } from '../components/Layout';
import { getMode } from '../lib/mode';
import { DesktopScanner, MobileScanner } from '../views/Scanner';

// FR15: staff check tickets in at the gate. Phone: camera; desktop and website: USB barcode reader or typing.
function WebStaff() {
  return <Page footer={false}><DesktopScanner /></Page>;
}

// each interface has its own gate screen
export default function StaffRoute() {
  const mode = getMode();
  return mode === 'mobile' ? <MobileScanner /> : mode === 'desktop' ? <DesktopScanner /> : <WebStaff />;
}
