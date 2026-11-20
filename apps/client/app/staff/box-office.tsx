import React from 'react';
import { Guard } from '../../components/Guard';
import BoxOfficeView from '../../views/desktop/BoxOffice';

export default function BoxOfficeRoute() {
  return (
    <Guard roles={['STAFF', 'ORGANIZER', 'ADMIN']}>
      <BoxOfficeView />
    </Guard>
  );
}
