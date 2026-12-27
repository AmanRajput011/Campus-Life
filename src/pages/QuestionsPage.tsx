import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';

/** Redirect legacy /questions links cleanly into Examinations -> Important Questions. */
export const QuestionsPage: React.FC = () => {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set('tab', 'questions');
  return <Navigate to={`/exams?${next.toString()}`} replace />;
};
