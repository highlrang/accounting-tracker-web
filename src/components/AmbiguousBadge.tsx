import React from 'react';
import { AMBIGUOUS_MATCH_MESSAGE } from '../types';

const AmbiguousBadge: React.FC = () => (
  <span
    title={AMBIGUOUS_MATCH_MESSAGE}
    style={{
      display: 'inline-block',
      marginLeft: '6px',
      padding: '2px 8px',
      borderRadius: '10px',
      backgroundColor: '#fef3c7',
      color: '#b45309',
      fontSize: '12px',
      fontWeight: 600
    }}
  >
    검토 필요
  </span>
);

export default AmbiguousBadge;
