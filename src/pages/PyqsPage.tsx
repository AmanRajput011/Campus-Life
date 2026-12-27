import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';

/** Redirect legacy /pyqs links cleanly into Examinations -> Previous Year Questions. */
export const PyqsPage: React.FC = () => {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set('tab', 'pyqs');
  return <Navigate to={`/exams?${next.toString()}`} replace />;
};
