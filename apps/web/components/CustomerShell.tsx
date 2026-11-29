'use client';
import CustomerHeader from './CustomerHeader';

export default function CustomerShell({ userId, customerName, active, children }: { userId: string; customerName: string; active?: 'orders'; children: React.ReactNode }) {
  return (
    <>
      <CustomerHeader userId={userId} customerName={customerName} active={active} />
      {children}
    </>
  );
}
